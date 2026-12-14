import { chromium } from '@playwright/test';
import { writeFile } from 'node:fs/promises';

// 找出四个新页面里实际用标题宋体（Kandao Song）显示的字，写进 scripts/song-chars.txt，
// scripts/subset-fonts.py 按它来裁字体。标题宋体只用在标题这类大字上，正文不用，所以只装这些字。
// 先运行 npm run dev，再运行 npm run font:chars。
const pages = ['', 'projects.html', 'room.html', 'hangout.html'];
const sizes = [
  [1440, 900],
  [390, 844],
];

const collect = () => {
  const found = new Set();
  const first = (style) =>
    style.fontFamily
      .split(',')[0]
      .trim()
      .replace(/^["']|["']$/g, '');
  for (const el of document.querySelectorAll('body *')) {
    if (['SCRIPT', 'STYLE', 'NOSCRIPT', 'TEMPLATE'].includes(el.tagName)) continue;
    if (first(getComputedStyle(el)) === 'Kandao Song') {
      for (const node of el.childNodes) {
        if (node.nodeType === Node.TEXT_NODE) for (const ch of node.nodeValue) found.add(ch);
      }
    }
    for (const pseudo of ['::before', '::after']) {
      const style = getComputedStyle(el, pseudo);
      if (style.content === 'none' || style.content === 'normal') continue;
      if (first(style) === 'Kandao Song') for (const ch of style.content) found.add(ch);
    }
  }
  return [...found].join('');
};

const browser = await chromium.launch({
  channel: process.env.PLAYWRIGHT_CHANNEL || (process.platform === 'win32' ? 'msedge' : undefined),
});
try {
  const chars = new Set();
  for (const path of pages) {
    for (const javaScriptEnabled of [true, false]) {
      for (const [width, height] of sizes) {
        const context = await browser.newContext({
          viewport: { width, height },
          javaScriptEnabled,
        });
        const page = await context.newPage();
        await page.goto(`http://127.0.0.1:4173/${path}`);
        await page.waitForTimeout(javaScriptEnabled ? 2000 : 300);
        for (const ch of await page.evaluate(collect)) chars.add(ch);
        await context.close();
      }
    }
  }
  const text = [...chars]
    .filter((ch) => ch.trim())
    .sort()
    .join('');
  await writeFile('scripts/song-chars.txt', `${text}\n`);
  console.log(`scripts/song-chars.txt：${[...text].length} 个字`);
} finally {
  await browser.close();
}

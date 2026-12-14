import { chromium } from '@playwright/test';
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

// 缺字检查：打开每个页面，找出实际用「Kandao Song / Kandao Serif」显示的字（含 ::before / ::after
// 和输入框的占位文字），看裁剪后的字体里有没有这些字。有缺字时以非零码退出。
// 需要 Python 和 fonttools（读字体的字符表）。先运行 npm run dev，再运行 npm run font:check。
const root = resolve(import.meta.dirname, '..');
const site = (process.env.SITE_URL || 'http://127.0.0.1:4173').replace(/\/$/, '');
const pages = [
  '',
  'projects.html',
  'room.html',
  'hangout.html',
  'resume.html',
  'blog/',
  'missing-page',
];

const cmap = (file) =>
  new Set(
    JSON.parse(
      execFileSync(
        'python',
        [
          '-c',
          'import sys,json;from fontTools.ttLib import TTFont;print(json.dumps(sorted(TTFont(sys.argv[1]).getBestCmap().keys())))',
          resolve(root, file),
        ],
        { encoding: 'utf8' },
      ),
    ),
  );
const fonts = {
  'Kandao Song': cmap('assets/fonts/kandao-song.woff2'),
  'Kandao Serif': cmap('assets/fonts/kandao-serif.woff2'),
};

const grab = () => {
  const out = {};
  const add = (family, text) => {
    if (!text) return;
    out[family] ||= new Set();
    for (const ch of text) out[family].add(ch);
  };
  const first = (style) =>
    style.fontFamily
      .split(',')[0]
      .trim()
      .replace(/^["']|["']$/g, '');
  for (const el of document.querySelectorAll('body *')) {
    if (['SCRIPT', 'STYLE', 'NOSCRIPT', 'TEMPLATE'].includes(el.tagName)) continue;
    const family = first(getComputedStyle(el));
    for (const node of el.childNodes)
      if (node.nodeType === Node.TEXT_NODE) add(family, node.nodeValue);
    if (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA') add(family, el.placeholder || '');
    for (const pseudo of ['::before', '::after']) {
      const style = getComputedStyle(el, pseudo);
      if (style.content && style.content !== 'none' && style.content !== 'normal')
        add(first(style), style.content.replace(/^["']|["']$/g, ''));
    }
  }
  return Object.fromEntries(Object.entries(out).map(([k, v]) => [k, [...v].join('')]));
};

const browser = await chromium.launch({
  channel: process.env.PLAYWRIGHT_CHANNEL || (process.platform === 'win32' ? 'msedge' : undefined),
});
let bad = 0;
try {
  for (const path of pages) {
    for (const javaScriptEnabled of [true, false]) {
      const context = await browser.newContext({
        viewport: { width: 1440, height: 900 },
        javaScriptEnabled,
      });
      const page = await context.newPage();
      await page.goto(`${site}/${path}`);
      await page.waitForTimeout(javaScriptEnabled ? 2500 : 600);
      const got = await page.evaluate(grab);
      for (const [family, set] of Object.entries(fonts)) {
        const text = got[family] || '';
        const miss = [...new Set(text)].filter((ch) => ch.trim() && !set.has(ch.codePointAt(0)));
        if (text)
          console.log(
            `${path || 'index'}${javaScriptEnabled ? '' : '（无脚本）'} · ${family}：用到 ${new Set(text).size} 个字，缺 ${miss.length} 个 ${miss.join('')}`,
          );
        bad += miss.length;
      }
      await context.close();
    }
  }
} finally {
  await browser.close();
}

// 脚本里写着、但打开页面时还没显示出来的字（比如首页轮换的句子还没轮到）：
// 把脚本里引号中的字也查一遍。和 subset-fonts.py 一样，整行注释不算。
const scripts = {
  'Kandao Song': ['home', 'work', 'room', 'dorm'],
  'Kandao Serif': ['site'],
};
for (const [family, names] of Object.entries(scripts)) {
  for (const name of names) {
    const code = readFileSync(resolve(root, `assets/js/${name}.js`), 'utf8')
      .split('\n')
      .filter((line) => !/^\s*(\/\/|\*|\/\*)/.test(line))
      .join('\n');
    const text = (code.match(/'(?:\\.|[^'\\\n])*'|"(?:\\.|[^"\\\n])*"|`(?:\\.|[^`\\])*`/g) || [])
      .join('')
      .replace(/[\x00-\x7f]/g, '');
    const miss = [...new Set(text)].filter(
      (ch) => ch.trim() && !fonts[family].has(ch.codePointAt(0)),
    );
    console.log(
      `assets/js/${name}.js 里的字 · ${family}：用到 ${new Set(text).size} 个字，缺 ${miss.length} 个 ${miss.join('')}`,
    );
    bad += miss.length;
  }
}
console.log(bad ? `有 ${bad} 处缺字` : '没有缺字');
if (bad) process.exit(1);

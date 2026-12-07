import { chromium } from '@playwright/test';

// 先运行 npm run dev。生成的 PDF 和分享图会提交进仓库，GitHub Pages 不需要构建它们。
const browser = await chromium.launch({
  channel: process.env.PLAYWRIGHT_CHANNEL || (process.platform === 'win32' ? 'msedge' : undefined),
});
try {
  const page = await browser.newPage({ viewport: { width: 1200, height: 630 } });
  await page.goto('http://127.0.0.1:4173/resume.html');
  await page.evaluate(() => document.fonts.ready);
  await page.emulateMedia({ media: 'print' });
  await page.pdf({
    path: 'assets/resume.pdf',
    format: 'A4',
    printBackground: true,
    preferCSSPageSize: true,
    tagged: true,
  });

  const preview = await browser.newPage({
    viewport: { width: 1200, height: 630 },
    deviceScaleFactor: 1,
  });
  await preview.goto('http://127.0.0.1:4173/');
  await preview.evaluate(() => document.fonts.ready);
  await preview.locator('[data-hero-img]').evaluate((image) => image.decode());
  await preview.waitForTimeout(3500);
  await preview.screenshot({ path: 'assets/img/social-preview.png' });
  console.log('Exported assets/resume.pdf and the 1200 × 630 social preview.');
} finally {
  await browser.close();
}

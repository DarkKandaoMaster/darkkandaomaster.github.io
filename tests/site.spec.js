import { test, expect } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { readdirSync } from 'node:fs';
import { resolve, sep } from 'node:path';
import { pages } from '../scripts/site-files.mjs';

const publicOrigin = 'https://darkkandaomaster.com';
const newPages = ['/', '/work.html', '/room.html', '/dorm.html'];
const legacyPages = ['/blog/', '/resume.html'];
const publicPages = [...newPages, ...legacyPages];

test('公开页面没有求职字样，简历保留求职意向', async ({ page }) => {
  for (const path of [...newPages, '/blog/']) {
    await page.goto(path);
    await expect(page.locator('body'), path).not.toContainText(/求职|正在找|找工作|找实习/);
  }
  await page.goto('/resume.html');
  await expect(page.locator('main')).toContainText('求职意向');
});

// 会发布的全部文本文件：所有页面、assets/css/*.css、assets/js/**/*.js、assets/data/*.json
// （第三方的 assets/vendor/ 不在其中）
const root = resolve(import.meta.dirname, '..');
const filesIn = (dir, pattern) =>
  readdirSync(resolve(root, dir), { recursive: true })
    .filter((name) => pattern.test(name))
    .map((name) => `${dir}/${name.split(sep).join('/')}`);
const publishedTextFiles = [
  ...pages,
  ...filesIn('assets/css', /\.css$/),
  ...filesIn('assets/js', /\.js$/),
  ...filesIn('assets/data', /\.json$/),
];

test('页面、脚本、样式和数据没有手机号', async ({ request }) => {
  expect(publishedTextFiles).toEqual(
    expect.arrayContaining(['index.html', 'assets/css/site.css', 'assets/js/intro/index.js']),
  );
  // 清单从仓库里取，内容从服务器取：CI 里查的是发布用的 dist/
  for (const path of [...publicPages, ...publishedTextFiles.map((file) => `/${file}`)]) {
    const response = await request.get(path);
    expect(response.status(), path).toBe(200);
    expect(await response.text(), path).not.toMatch(/(?<!\d)1[3-9]\d{9}(?!\d)/);
  }
});

for (const path of newPages) {
  test(`${path} 从首屏到页底只请求本站资源且不加载旧样式或脚本`, async ({ page }) => {
    const requests = [];
    page.on('request', (request) => requests.push(new URL(request.url())));
    await page.goto(path, { waitUntil: 'networkidle' });

    // 首页和作品页宽屏时是一屏一页的翻页：按 End 翻到最后一页
    const paged = page.locator('.kd[data-mode="paged"]');
    if (await paged.count()) {
      await page.keyboard.press('End');
      await expect(paged).toHaveAttribute('data-page', path === '/' ? '6' : '8');
    } else {
      await page.evaluate(() =>
        window.scrollTo({ top: document.documentElement.scrollHeight, behavior: 'instant' }),
      );
    }
    await page.evaluate(
      () => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))),
    );
    await page.waitForLoadState('networkidle');

    const origin = new URL(page.url()).origin;
    const thirdParty = requests.filter(
      (url) => !['data:', 'blob:'].includes(url.protocol) && url.origin !== origin,
    );
    expect
      .soft(
        thirdParty.map((url) => url.href),
        path,
      )
      .toEqual([]);

    const legacyAssets = ['/assets/css/site.css', '/assets/js/site.js'];
    expect(
      requests.filter((url) => legacyAssets.includes(url.pathname)).map((url) => url.href),
      path,
    ).toEqual([]);
  });
}

for (const path of publicPages) {
  test(`${path} 有页面标题、简体中文声明、规范网址和可访问的分享图`, async ({ page, request }) => {
    await page.goto(path);
    await expect(page.locator('h1')).toHaveCount(1);
    await expect(page.locator('html')).toHaveAttribute('lang', 'zh-CN');
    await expect(page).toHaveTitle(/\S/);
    await expect(page.locator('link[rel="canonical"]')).toHaveAttribute(
      'href',
      /^https:\/\/darkkandaomaster\.com\//,
    );

    const socialImage = page.locator('meta[property="og:image"]');
    if (await socialImage.count()) {
      const image = new URL(await socialImage.getAttribute('content'), page.url());
      const response = await request.get(image.pathname + image.search);
      expect(response.status(), `${path} 的分享图 ${image.href}`).toBe(200);
    }
  });

  test(`${path} 的站内链接和锚点都能到达`, async ({ page, request }) => {
    await page.goto(path);
    const links = await page
      .locator('a[href]')
      .evaluateAll((anchors) => anchors.map((anchor) => anchor.getAttribute('href')));
    const source = new URL(page.url());

    for (const href of new Set(links)) {
      const target = new URL(href, source);
      if (target.origin !== source.origin && target.origin !== publicOrigin) continue;

      const targetPath = target.pathname + target.search;
      const description = `${path} 的链接 ${href}`;
      const response = await request.get(source.origin + targetPath);
      expect.soft(response.status(), description).toBe(200);
      if (response.status() === 200 && target.hash) {
        const id = decodeURIComponent(target.hash.slice(1));
        const hasAnchor = await page.evaluate(
          ({ html, id }) =>
            new DOMParser().parseFromString(html, 'text/html').getElementById(id) !== null,
          { html: await response.text(), id },
        );
        expect.soft(hasAnchor, `${description} 缺少锚点 ${target.hash}`).toBe(true);
      }
    }
  });
}

for (const width of [320, 390, 768, 1024, 1440]) {
  test(`简历和博客在 ${width}px 宽时标题可见且没有横向滚动条`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    for (const path of legacyPages) {
      await page.goto(path);
      const [content, viewport] = await page.evaluate(() => [
        document.documentElement.scrollWidth,
        innerWidth,
      ]);
      expect(content, path).toBeLessThanOrEqual(viewport);
      await expect(page.locator('h1'), path).toBeVisible();
    }
  });
}

for (const path of [...legacyPages, '/missing-page']) {
  test(`${path} 在减少动效时通过 WCAG 自动检查`, async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.goto(path);
    const results = await new AxeBuilder({ page })
      .withTags(['wcag2a', 'wcag2aa', 'wcag21aa'])
      .analyze();
    expect(
      results.violations.map(({ id, nodes }) => ({
        id,
        nodes: nodes.map((node) => ({ target: node.target, summary: node.failureSummary })),
      })),
    ).toEqual([]);
  });
}

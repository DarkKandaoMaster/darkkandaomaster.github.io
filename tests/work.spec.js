import { test, expect } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';

test('作品页正确显示标题和两张主推作品卡，资源加载无报错', async ({ page }) => {
  const errors = [];
  page.on('pageerror', (error) => errors.push(error.message));
  page.on('console', (message) => {
    if (message.type() === 'error') errors.push(message.text());
  });
  page.on('requestfailed', (request) => {
    errors.push(`${request.failure()?.errorText} ${request.url()}`);
  });
  page.on('response', (response) => {
    if (response.status() >= 400) errors.push(`${response.status()} ${response.url()}`);
  });

  await page.goto('/work.html');
  await expect(page).toHaveTitle(/作品/);
  const title = page.getByRole('heading', { level: 1 });
  await expect(title).toHaveCount(1);
  await expect(title).toHaveText('作品');
  for (const name of ['QuickSay', 'LineHush']) {
    await expect(page.getByRole('heading', { level: 2, name, exact: true })).toBeVisible();
  }

  await page
    .locator('#linehush')
    .evaluate((section) => section.scrollIntoView({ behavior: 'instant' }));
  await expect
    .poll(() =>
      page
        .locator('img')
        .evaluateAll((images) => images.every((img) => img.complete && img.naturalWidth > 0)),
    )
    .toBe(true);
  expect(errors).toEqual([]);
});

test('筛选项显示对应的仓库卡片', async ({ page }) => {
  await page.goto('/work.html#skills');
  const visibleCards = page.locator('.kd-rc:visible');
  await expect(visibleCards).toHaveCount(16);

  const filters = [
    ['Skill', 'skill', 6],
    ['补丁和脚本', 'patch', 3],
    ['给别人项目的贡献', 'pr', 3],
    ['学校和比赛', 'school', 4],
    ['全部', 'all', 16],
  ];
  for (const [label, key, count] of filters) {
    const button = page.getByRole('button', { name: new RegExp('^' + label) });
    await button.click();
    await expect(button).toHaveAttribute('aria-pressed', 'true');
    await expect(visibleCards).toHaveCount(count);
    if (key !== 'all') {
      await expect(page.locator(`[data-group="${key}"] .kd-rc:visible`)).toHaveCount(count);
    }
  }
});

test('直接打开脚本锚点时，目录树在吸顶筛选条下方可见', async ({ page }) => {
  await page.goto('/work.html#scripts');
  const tree = page.locator('#scripts .kd-tree-r');
  await expect(tree).toBeInViewport();
  await expect(page.locator('#scripts')).toHaveAttribute('data-in', '1');
  await expect
    .poll(() =>
      tree.evaluate(
        (element) =>
          element.getBoundingClientRect().top >=
          document.querySelector('.kd-fwrap').getBoundingClientRect().bottom,
      ),
    )
    .toBe(true);
  await expect(tree.locator('li')).toHaveCount(11);
});

test('禁用 JavaScript 后仍显示两张主推作品卡、所有仓库卡和目录树', async ({ browser, baseURL }) => {
  const context = await browser.newContext({ baseURL, javaScriptEnabled: false });
  try {
    const page = await context.newPage();
    await page.goto('/work.html');
    for (const path of ['#quicksay', '#linehush']) {
      const section = page.locator(path);
      await expect(section.getByRole('heading', { level: 2 })).toBeVisible();
      await expect(section.locator('.kd-stage')).toBeVisible();
    }
    await expect(page.locator('.kd-rc:visible')).toHaveCount(16);
    await expect(page.locator('#scripts .kd-tree-r li:visible')).toHaveCount(11);
    await expect(page.locator('#quicksay .kd-stats dd')).toHaveText(['82', '1262', 'v2.2.0']);
    await expect(page.locator('#linehush .kd-stats dd')).toHaveText('6');
  } finally {
    await context.close();
  }
});

for (const width of [320, 390, 768, 1024, 1440]) {
  test(`作品页在 ${width}px 宽度下无横向滚动条`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    await page.goto('/work.html');
    await page.evaluate(() => document.fonts.ready);
    const [content, viewport] = await page.evaluate(() => [
      document.documentElement.scrollWidth,
      innerWidth,
    ]);
    expect(content).toBeLessThanOrEqual(viewport);
    await expect(page.getByRole('heading', { level: 1, name: '作品' })).toBeVisible();
  });
}

test('减少动效时符合 axe 的 WCAG A 和 AA 检查', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/work.html');
  await expect(page.locator('.kd')).toHaveAttribute('data-reduced', '1');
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

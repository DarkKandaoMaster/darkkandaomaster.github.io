import { expect, test } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';

test('小屋只有你和站长，操作时只加载本站静态文件', async ({ page }) => {
  const errors = [];
  const requests = [];
  page.on('pageerror', (error) => errors.push(error.message));
  page.on('console', (message) => {
    if (message.type() === 'error') errors.push(message.text());
  });
  page.on('requestfailed', (request) => errors.push(request.url()));
  page.on('response', (response) => {
    if (response.status() >= 400) errors.push(`${response.status()} ${response.url()}`);
  });
  page.on('request', (request) => requests.push(request));

  await page.goto('/dorm.html');
  const heading = page.getByRole('heading', { level: 1 });
  await expect(heading).toHaveCount(1);
  await expect(heading).toHaveText('推门之后');
  await expect(page.locator('[data-pid]')).toHaveCount(2);
  await expect(page.locator('.kd-online, .kd-vis, [data-sky]')).toHaveCount(0);
  await expect(page.getByRole('link', { name: /回到 3D 房间/ })).toHaveAttribute(
    'href',
    'room.html',
  );

  const host = page.getByRole('button', { name: /点一下她会说话/ });
  await host.press('Enter');
  await expect(page.locator('.kd-host .kd-say')).toHaveText('欢迎来玩～');

  await page.getByRole('button', { name: '坐下', exact: true }).click();
  await expect(page.getByRole('button', { name: '站起来' })).toHaveAttribute(
    'aria-pressed',
    'true',
  );
  await page.getByRole('button', { name: '站起来' }).click();
  await expect(page.locator('.kd-you')).toHaveAttribute('data-pose', 'stand');

  for (const [name, anchor] of [
    ['QuickSay', 'quicksay'],
    ['LineHush', 'linehush'],
    ['Skills', 'skills'],
  ]) {
    const trigger = page.getByRole('button', { name: new RegExp(`展品 ${name}`) });
    await trigger.press('Enter');
    const card = page.getByRole('dialog', { name });
    const link = card.getByRole('link', { name: '去作品页看看' });
    await expect(card).toBeVisible();
    await expect(link).toHaveAttribute('href', `work.html#${anchor}`);
    await expect(link).toBeFocused();
    await page.keyboard.press('Escape');
    await expect(card).toBeHidden();
    await expect(trigger).toBeFocused();
  }

  const throwButton = page.getByRole('button', { name: '扔纸飞机' });
  const planes = page.locator('[data-throw]');
  await throwButton.click();
  await expect(planes).toHaveCount(1);
  const start = await planes.first().boundingBox();
  await expect
    .poll(async () => (await planes.first().boundingBox()).x)
    .toBeGreaterThan(start.x + 60);

  await throwButton.evaluate((button) => {
    for (let i = 0; i < 30; i++) button.click();
  });
  await expect(planes).toHaveCount(31);
  await expect(planes).toHaveCount(0, { timeout: 7000 });
  await expect(page.locator('.kd-online, .kd-vis, [data-sky]')).toHaveCount(0);

  const origin = new URL(page.url()).origin;
  expect(requests.some((request) => request.url().endsWith('/assets/img/kd/plane.webp'))).toBe(
    true,
  );
  for (const request of requests) {
    const url = new URL(request.url());
    expect(url.origin, request.url()).toBe(origin);
    expect(url.pathname, request.url()).toMatch(/^\/(?:dorm\.html|assets\/.+)$/);
    expect(url.search, request.url()).toBe('');
    expect(request.method(), request.url()).toBe('GET');
  }
  expect(errors).toEqual([]);
});

test('打招呼后站长挥手回应，说完接着打字，几句话轮流说', async ({ page }) => {
  await page.goto('/dorm.html');
  const host = page.locator('.kd-host');
  const wave = page.getByRole('button', { name: '打招呼' });
  await expect(host).toHaveAttribute('data-act', 'type');
  await wave.click();
  await expect(page.locator('.kd-you .kd-say')).toHaveText('你好～');
  await expect(host).toHaveAttribute('data-act', /^wave-/);
  await expect(host.locator('.kd-say')).toHaveText('你好呀～');
  await expect(host).toHaveAttribute('data-act', 'type', { timeout: 3000 });
  await expect(host).toHaveAttribute('data-pose', 'sit');
  await wave.click();
  await expect(host.locator('.kd-say')).toHaveText('嗨，随便逛逛吧！');
});

test('减少动效时站长不挥手，但仍然回话', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/dorm.html');
  await page.getByRole('button', { name: '打招呼' }).press('Enter');
  await expect(page.locator('.kd-host .kd-say')).toHaveText('你好呀～');
  await expect(page.locator('.kd-host')).toHaveAttribute('data-act', 'type');
});

test('满 48 架时继续发射并回收最早的一架', async ({ page }) => {
  await page.clock.install();
  await page.goto('/dorm.html');
  const button = page.getByRole('button', { name: '扔纸飞机' });
  await expect(button).toBeEnabled();
  await button.evaluate((button) => {
    button.click();
    button.click();
  });
  await page.clock.runFor(800);
  await button.evaluate((button) => {
    for (let i = 2; i < 48; i++) button.click();
  });
  await page.clock.runFor(300);

  // 挥手 200 毫秒后才离手：前两架同时扔出，位置一样；第 49 架回收最早的那一架，让它回到手边重新飞
  const spot = () =>
    page.evaluate(() =>
      [0, 1].map((i) => {
        const box = document.querySelector(`[data-throw="${i}"]`).getBoundingClientRect();
        return [box.x, box.y];
      }),
    );
  const before = await spot();
  expect(Math.hypot(before[0][0] - before[1][0], before[0][1] - before[1][1])).toBeLessThan(1);
  await page.evaluate(() => (window.__oldest = document.querySelector('[data-throw="0"]')));
  await button.evaluate((button) => button.click());
  await page.clock.runFor(260);
  const after = await spot();
  expect(await page.locator('[data-throw]').count()).toBe(48);
  expect(
    await page.evaluate(() => window.__oldest === document.querySelector('[data-throw="0"]')),
  ).toBe(true);
  expect(Math.hypot(after[0][0] - after[1][0], after[0][1] - after[1][1])).toBeGreaterThan(40);
});

test('人数入口能按实际人数更新访客并恢复未知状态', async ({ page }) => {
  await page.goto('/dorm.html');
  await page.evaluate(async () => {
    const { setOnline } = await import('/assets/js/dorm.js');
    setOnline(12);
  });
  await expect(page.locator('.kd-vis')).toHaveCount(7);
  await expect(page.locator('[data-sky]')).toHaveCount(4);
  await expect(page.locator('.kd-online .kd-num')).toHaveText(['12', '8', '4']);
  await page.evaluate(async () => {
    const { setOnline } = await import('/assets/js/dorm.js');
    setOnline(null);
  });
  await expect(page.locator('.kd-online, .kd-vis, [data-sky]')).toHaveCount(0);
});

test.describe('禁用脚本', () => {
  test.use({ javaScriptEnabled: false, viewport: { width: 390, height: 844 } });

  test('小屋和小人静止显示，三件展品的说明可以滚动阅读', async ({ page }) => {
    await page.goto('/dorm.html');
    await expect(page.locator('.kd[data-js]')).toHaveCount(0);
    const house = page.locator('.kd-house');
    await expect(house).toBeInViewport({ ratio: 0.8 });
    for (const actor of ['you', 'host']) {
      const figure = page.locator(`.kd-${actor} .kd-p-fig`);
      await expect(figure).toBeInViewport({ ratio: 1 });
      await expect(figure).toHaveCSS('animation-name', 'none');
    }

    await expect(page.locator('.kd-exhibits dt')).toHaveText(['QuickSay', 'LineHush', 'Skills']);
    await expect(page.locator('.kd-exhibits dd')).toHaveText([
      '一款快捷短语软件。',
      '只有纯文本和图片的日记编辑器。',
      '给 AI 定的工作方法。',
    ]);
    await page.locator('.kd-exhibits dd').last().scrollIntoViewIfNeeded();
    await expect(page.locator('.kd-exhibits dd').last()).toBeInViewport();
    await expect(page.locator('[data-door]')).toBeVisible();
    await expect(page.locator('[data-door]')).toHaveAttribute('href', 'room.html');
  });
});

for (const width of [320, 390, 768, 1024, 1440]) {
  test(`${width}px 宽无横向滚动`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    await page.goto('/dorm.html');
    await expect(page.locator('.kd-house')).toBeVisible();
    const [content, viewport] = await page.evaluate(() => [
      document.documentElement.scrollWidth,
      window.innerWidth,
    ]);
    expect(content).toBeLessThanOrEqual(viewport);
  });
}

test('减少动效时可以键盘移动，页面和展品卡片通过 axe 检查', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/dorm.html');
  await expect(page.locator('.kd[data-reduced][data-go]')).toBeVisible();

  const floor = page.getByRole('button', { name: /^二楼/ });
  await floor.press('Enter');
  await expect(page.locator('.kd-you')).toHaveAttribute('style', /388px/);
  await expect(page.locator('.kd-you[data-walk]')).toHaveCount(0);
  await page.getByRole('button', { name: '扔纸飞机' }).press('Enter');
  await expect(page.locator('.kd-you .kd-say')).toHaveText('飞走啦～');
  await expect(page.locator('[data-throw]')).toHaveCount(0);

  const checkAxe = async () => {
    const results = await new AxeBuilder({ page })
      .withTags(['wcag2a', 'wcag2aa', 'wcag21aa'])
      .analyze();
    expect(
      results.violations.map(({ id, nodes }) => ({
        id,
        nodes: nodes.map((node) => ({ target: node.target, summary: node.failureSummary })),
      })),
    ).toEqual([]);
  };
  await checkAxe();
  await page.getByRole('button', { name: /展品 QuickSay/ }).press('Enter');
  await expect(page.getByRole('dialog', { name: 'QuickSay' })).toBeVisible();
  await checkAxe();
});

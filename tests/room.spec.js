import { expect, test } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';

const items = [
  ['显示器', 'work.html#quicksay'],
  ['日记本', 'work.html#linehush'],
  ['书架', 'work.html#skills'],
  ['不关机的电脑', './#exp'],
  ['亚克力立牌', './'],
  ['键盘', 'work.html#scripts'],
  ['墙上的相框'],
  ['窗户', './#contact'],
];

test.use({ reducedMotion: 'reduce' });

async function openRoom(page) {
  await page.goto('/room.html');
  const root = page.locator('.kd');
  await page.locator('.kd[data-js], .kd.no-webgl').waitFor({ state: 'attached' });
  const interactive = (await root.getAttribute('data-js')) !== null;
  if (interactive) await expect(page.locator('[data-stage]')).toHaveAttribute('data-loaded', '1');
  return interactive;
}

async function expectFallback(page) {
  await expect(page.locator('.rm-amb')).toHaveCount(0);
  const fallback = page.locator('[data-fallback]');
  const image = fallback.getByRole('img', { name: /^夜里的房间/ });
  await expect(image).toBeVisible();
  await expect(image).toHaveAttribute('src', 'assets/img/kd/room-fallback.webp');
  await expect(image).toHaveJSProperty('naturalWidth', 2880);
  await expect(fallback.locator('[data-item]')).toHaveCount(8);
  for (const [name, href] of items) {
    const row = fallback.getByRole('listitem').filter({
      has: page.getByRole('heading', { name, exact: true }),
    });
    await expect(row).toBeVisible();
    await expect(row.locator('p')).not.toBeEmpty();
    if (href) await expect(row.getByRole('link')).toHaveAttribute('href', href);
    else await expect(row.getByRole('link')).toHaveCount(0);
  }
  await expect(fallback.getByRole('link', { name: '推门' })).toHaveAttribute('href', 'dorm.html');
}

test('房间页加载正常，保留一个一级标题', async ({ page }) => {
  const errors = [];
  page.on('pageerror', (error) => errors.push(error.message));
  page.on('console', (message) => {
    if (message.type() === 'error') errors.push(message.text());
  });
  page.on('response', (response) => {
    if (response.status() >= 400) errors.push(`${response.status()} ${response.url()}`);
  });
  page.on('requestfailed', (request) =>
    errors.push(`${request.failure()?.errorText} ${request.url()}`),
  );

  const interactive = await openRoom(page);
  const headings = page.getByRole('heading', { level: 1 });
  await expect(headings).toHaveCount(1);
  await expect(headings).toHaveText('砍刀的房间');
  if (interactive) {
    await expect(page.locator('[data-canvas]')).toBeVisible();
    const ambient = page.locator('.rm-amb');
    await expect(ambient).toBeVisible();
    await expect(ambient.locator('.rm-star')).toHaveCount(9);
    const seams = ambient.locator('.rm-crack polyline');
    await expect(seams).toHaveCount(2);
    await expect(seams.first()).toHaveAttribute('points', /^\S+(?: \S+){3}$/);
  } else {
    await expectFallback(page);
  }
  expect(errors).toEqual([]);
});

test('鼠标打开卡片时焦点留在卡片外，Esc 仍可收起', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  if (!(await openRoom(page))) {
    await expectFallback(page);
    return;
  }

  await page.mouse.click(905, 416);
  const card = page.locator('[data-card]');
  await expect(card).toBeVisible();
  await expect(card.getByRole('heading')).toHaveText('显示器');
  expect(await card.evaluate((el) => el.contains(document.activeElement))).toBe(false);
  await page.keyboard.press('Escape');
  await expect(card).toBeHidden();
});

test('键盘可打开、切换和收起卡片，已读灯按物件保存', async ({ page }) => {
  if (!(await openRoom(page))) {
    await expectFallback(page);
    return;
  }

  const card = page.locator('[data-card]');
  const diary = page.getByRole('button', { name: '日记本', exact: true });
  await diary.press('Enter');
  await expect(card).toBeVisible();
  await expect(card.getByRole('heading')).toHaveText('日记本');
  await expect(card.getByRole('link')).toHaveAttribute('href', 'work.html#linehush');
  await expect(card.getByRole('button', { name: '收起' })).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(card).toBeHidden();
  await expect(diary).toBeFocused();

  const frames = page.getByRole('button', { name: '墙上的相框' });
  await frames.first().press('Enter');
  await expect(card.getByRole('heading')).toHaveText('墙上的相框');
  await expect(card.locator('p')).toHaveText('三张都是我在游戏里截的风景照。');
  await expect(card.getByRole('link')).toHaveCount(0);
  for (const frame of await frames.all()) await expect(frame).toHaveAttribute('data-seen', 'true');

  const window = page.getByRole('button', { name: '窗户', exact: true });
  await window.press('Enter');
  await expect(card.getByRole('link')).toHaveAttribute('href', './#contact');
  await window.press('Enter');
  await expect(card).toBeHidden();
  await expect(window).toBeFocused();
  await window.press('Enter');
  await card.getByRole('button', { name: '收起' }).click();
  await expect(card).toBeHidden();
  await expect(window).toBeFocused();

  const door = page.getByRole('link', { name: '门', exact: true });
  await expect(door).toHaveAttribute('href', 'dorm.html');
  await door.focus();
  await expect(page.locator('.kd')).toHaveAttribute('data-door', '');
  await diary.focus();
  await expect(page.locator('.kd')).not.toHaveAttribute('data-door');

  await page.reload();
  await expect(diary).toHaveAttribute('data-seen', 'true');
  for (const frame of await frames.all()) await expect(frame).toHaveAttribute('data-seen', 'true');
});

test('WebGL 不可用时可读取物件清单', async ({ page }) => {
  await page.addInitScript(() => {
    const getContext = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = function (type, ...args) {
      if (type === 'webgl2') return null;
      return getContext.call(this, type, ...args);
    };
  });
  expect(await openRoom(page)).toBe(false);
  await expectFallback(page);
});

test.describe('无 JavaScript', () => {
  test.use({ javaScriptEnabled: false });

  test('房间图、八个物件和推门链接均可读', async ({ page }) => {
    await page.goto('/room.html');
    await expectFallback(page);
  });
});

test('320、390、768、1024、1440 像素宽均无横向滚动', async ({ page }) => {
  await openRoom(page);
  for (const width of [320, 390, 768, 1024, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    const contentWidth = await page.evaluate(() => document.documentElement.scrollWidth);
    expect(contentWidth, `${width}px`).toBeLessThanOrEqual(width);
  }
});

test('减少动效时通过 axe WCAG A / AA 检查', async ({ page }) => {
  if (await openRoom(page)) {
    await page.getByRole('button', { name: '日记本', exact: true }).press('Enter');
    await expect(page.locator('[data-card]')).toBeVisible();
  }
  const results = await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa', 'wcag21aa'])
    .analyze();
  expect(
    results.violations.map(({ id, nodes }) => ({
      id,
      nodes: nodes.map(({ target, failureSummary }) => ({ target, failureSummary })),
    })),
  ).toEqual([]);
});

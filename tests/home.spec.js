import { test, expect } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';

const sections = ['hero', 'hello', 'exp', 'ai', 'gallery', 'ask', 'contact'];
const stageOffset = (page) =>
  page
    .locator('[data-stage]')
    .evaluate((stage) => new DOMMatrix(getComputedStyle(stage).transform).m42);
const trackOffset = (page) =>
  page
    .locator('[data-track]')
    .evaluate((track) => new DOMMatrix(getComputedStyle(track).transform).m41);

test('首页标题正确，所有页面资源加载正常', async ({ page, baseURL }) => {
  const errors = [];
  page.on('requestfailed', (request) => errors.push(request.url()));
  page.on('response', (response) => {
    if (response.status() >= 400) errors.push(`${response.status()} ${response.url()}`);
    if (new URL(response.url()).origin !== new URL(baseURL).origin) errors.push(response.url());
  });
  page.on('pageerror', (error) => errors.push(error.message));
  page.on('console', (message) => {
    if (message.type() === 'error') errors.push(message.text());
  });

  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/');
  await expect(page).toHaveTitle(/砍刀/);
  await expect(page.locator('h1')).toHaveCount(1);
  await expect(page.locator('h1')).toContainText('我是砍刀');

  for (const id of sections.slice(1)) {
    await page.goto(`/#${id}`);
    await expect(page.locator(`#${id}`)).toBeInViewport();
  }
  expect(errors).toEqual([]);
});

test('滚轮翻页、经历先横移、End 与联系锚点', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto('/');
  const home = page.locator('.kd');
  const nav = page.getByRole('navigation', { name: '主导航', includeHidden: true });
  await expect(home).toHaveAttribute('data-mode', 'paged');
  await expect(nav).toBeHidden();

  await page.mouse.move(300, 40);
  await page.mouse.wheel(0, 120);
  await expect(home).toHaveAttribute('data-page', '1');
  await expect.poll(() => stageOffset(page)).toBe(-900);
  await expect(nav).toBeInViewport();

  await page.goto('/#exp');
  await expect.poll(() => stageOffset(page)).toBe(-1800);
  await page.mouse.wheel(0, 900);
  await expect.poll(() => trackOffset(page)).toBeLessThan(-100);
  await expect(home).toHaveAttribute('data-page', '2');
  const travel = await page
    .locator('[data-track] .kd-card')
    .last()
    .evaluate((card) => {
      const root = card.closest('.kd');
      const inset = Math.max(40, (root.clientWidth - 1160) / 2 + 40);
      return card.offsetLeft + card.offsetWidth - (root.clientWidth - inset);
    });
  await expect.poll(() => trackOffset(page)).toBe(-travel);
  await page.mouse.wheel(0, 120);
  await expect(home).toHaveAttribute('data-page', '3');
  await expect.poll(() => stageOffset(page)).toBe(-2700);

  await page.keyboard.press('End');
  await expect(home).toHaveAttribute('data-page', '6');
  await expect.poll(() => stageOffset(page)).toBe(-5400);
  await expect(page).toHaveURL(/#exp$/);

  await page.goto('/#contact');
  await expect.poll(() => stageOffset(page)).toBe(-5400);
  await page.reload();
  await expect.poll(() => stageOffset(page)).toBe(-5400);
  await expect(page.getByRole('heading', { name: '来聊聊吧！' })).toBeInViewport();

  const quote = page.getByRole('button', { name: '换一句' });
  await quote.focus();
  await expect(quote).toBeFocused();
  await expect.poll(() => stageOffset(page)).toBe(-900);
  await expect(quote).toBeInViewport();
});

test('「你好」页进场：头像先在正中，结束后回到左栏原位、卡片可见', async ({ page }) => {
  await page.setViewportSize({ width: 1512, height: 616 });
  await page.goto('/');
  const ava = page.locator('[data-ava]');
  // 进场前不可见，水平位置在内容区正中
  await expect(ava).toHaveCSS('opacity', '0');
  const start = await ava.evaluate((el) => {
    const hello = el.closest('.kd-hello');
    const cs = getComputedStyle(hello);
    const a = el.getBoundingClientRect(),
      h = hello.getBoundingClientRect();
    const pl = parseFloat(cs.paddingLeft),
      pr = parseFloat(cs.paddingRight);
    return a.left + a.width / 2 - (h.left + pl + (h.width - pl - pr) / 2);
  });
  expect(Math.abs(start)).toBeLessThan(1);

  await page.mouse.move(300, 40);
  await page.mouse.wheel(0, 120);
  await expect(page.locator('.kd')).toHaveAttribute('data-page', '1');
  for (const card of await page.locator('.kd-deco').all())
    await expect(card).toHaveCSS('opacity', '1', { timeout: 6000 });
  await expect(page.locator('[data-quotecol]')).toHaveCSS('opacity', '1');
  await expect(ava).toHaveCSS('translate', 'none');
  const end = await ava.evaluate((el) => {
    const a = el.getBoundingClientRect(),
      d = el.closest('[data-desk]').getBoundingClientRect();
    return a.left + a.width / 2 - (d.left + d.width / 2);
  });
  expect(Math.abs(end)).toBeLessThan(1);
});

// 开场模块是页面打开后现取的；等网络空闲再翻页，确保模块和特写图都到了
const flipToHello = async (page) => {
  await page.mouse.move(300, 40);
  await page.mouse.wheel(0, 120);
  await expect(page.locator('.kd')).toHaveAttribute('data-page', '1');
};

test('「你好」页开场：取了特写图，播完拿掉开场层，右边那句话是「最强」', async ({ page }) => {
  const requested = [];
  page.on('request', (request) => requested.push(new URL(request.url()).pathname));
  await page.goto('/', { waitUntil: 'networkidle' });
  const quote = page.locator('[data-quote-text]');
  const strongest = 'DarkKandaoMaster是最强的！！';
  // 先等那句话轮换走，才看得出开场把它换回了「最强」
  await expect(quote).not.toHaveText(strongest, { timeout: 10000 });

  await flipToHello(page);
  const intro = page.locator('.kd-intro');
  await expect(intro).toHaveCount(2);
  await expect(intro).toHaveCount(0, { timeout: 8000 });
  expect(await quote.textContent()).toBe(strongest);
  expect(requested).toContain('/assets/img/kd/cutin.webp');
});

test('「你好」页开场：特写图加载失败时照样播完，头像正常出现', async ({ page }) => {
  const errors = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await page.route('**/assets/img/kd/cutin.webp', (route) => route.abort());
  await page.goto('/', { waitUntil: 'networkidle' });

  await flipToHello(page);
  const intro = page.locator('.kd-intro');
  await expect(intro).toHaveCount(2);
  await expect(intro).toHaveCount(0, { timeout: 8000 });
  await expect(page.locator('[data-ava]')).toHaveCSS('opacity', '1');
  expect(errors).toEqual([]);
});

test('宽屏不翻页，后面各页的图片也会提前取好', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto('/');
  await expect(page.locator('.kd')).toHaveAttribute('data-mode', 'paged');
  const photos = page.locator('#gallery img');
  await expect(photos.first()).toBeAttached();
  await expect
    .poll(
      () => photos.evaluateAll((imgs) => imgs.every((img) => img.complete && img.naturalWidth > 0)),
      { timeout: 8000 },
    )
    .toBe(true);
  expect(await stageOffset(page)).toBe(0);
});

test('经历页进场结束后，热力图格子完全显示、没有缩放', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto('/#exp');
  await expect.poll(() => stageOffset(page)).toBe(-1800);
  const cells = page.locator('.kd-heat .kd-cell');
  for (const cell of [cells.first(), cells.last()]) {
    await expect
      .poll(() =>
        cell.evaluate((el) => {
          const cs = getComputedStyle(el);
          return cs.opacity + ' ' + new DOMMatrix(cs.transform).isIdentity;
        }),
      )
      .toBe('1 true');
  }
});

test('复制邮箱和群号', async ({ page, context }) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  await page.goto('/#contact');
  for (const [name, value] of [
    ['复制邮箱', '2837619550@qq.com'],
    ['复制群号', '1026364290'],
  ]) {
    await page.getByRole('button', { name }).click();
    await expect.poll(() => page.evaluate(() => navigator.clipboard.readText())).toBe(value);
  }
});

test('扔便签生成 GitHub 提交链接，刷新清除便签', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.route('**/assets/data/wall.json', (route) => route.fulfill({ json: [] }));
  await page.goto('/#ask');
  const notes = page.locator('[data-wall] .kd-note:visible');
  const draft = page.getByRole('textbox', { name: '写下你想问的问题' });
  const toss = page.getByRole('button', { name: '扔出去' });
  const question = '你平时用什么键盘？';
  await expect(notes).toHaveCount(1);
  await expect(toss).toBeDisabled();

  await draft.fill(question);
  await expect(page.locator('.kd-count')).toHaveText('9 / 200');
  await draft.press('End');
  await expect(page.locator('.kd')).toHaveAttribute('data-page', '5');

  await page.waitForLoadState('networkidle');
  const requests = [];
  const recordRequest = (request) => requests.push(request.url());
  page.on('request', recordRequest);
  await toss.click();
  await expect(notes).toHaveCount(2);
  const note = notes.filter({ has: page.getByRole('heading', { name: question }) });
  const link = note.getByRole('link', { name: '去 GitHub 提交，砍刀才收得到' });
  await expect(link).toBeVisible();
  const href = await link.getAttribute('href');
  const issueUrl =
    'https://github.com/DarkKandaoMaster/darkkandaomaster.github.io/issues/new?title=';
  expect(href.startsWith(issueUrl)).toBe(true);
  expect(decodeURIComponent(href.slice(issueUrl.length))).toBe('提问：' + question);
  await expect(draft).toHaveValue('');
  expect(requests).toEqual([]);
  page.off('request', recordRequest);

  await page.reload();
  await expect(notes).toHaveCount(1);
});

test('提问墙读取已回答的提问，按纯文本显示内容', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  const questions = [
    { q: '这是什么？<img src=x onerror=alert(1)>', a: '答复里的 <b> 也是文字。', n: 2 },
    { q: '网站会更新吗？', a: '会。', n: 1 },
  ];
  await page.route('**/assets/data/wall.json', (route) => route.fulfill({ json: questions }));
  await page.goto('/#ask');
  const wall = page.locator('[data-wall]');
  const notes = wall.locator('.kd-note:visible');
  await expect(notes).toHaveCount(3);
  for (const { q, a } of questions) {
    const heading = page.getByRole('heading', { name: q, exact: true });
    const note = notes.filter({ has: heading });
    await expect(note.locator('.kd-note-q')).toHaveText(q);
    await expect(note.locator('.kd-note-a')).toHaveText('砍刀' + a);
  }
  await expect(page.locator('img[src="x"]')).toHaveCount(0);
});

test.describe('禁用脚本', () => {
  test.use({ javaScriptEnabled: false });
  test('七页能够顺序阅读，长图和热力图可见', async ({ page }) => {
    await page.goto('/');
    await expect(page.locator('.kd')).toHaveAttribute('data-mode', 'free');
    await expect(page.locator('.kd[data-js]')).toHaveCount(0);
    const visibleContent = [
      ['首屏', page.getByRole('heading', { name: /我是砍刀/ })],
      ['你好', page.getByText('DarkKandaoMaster是最强的！！')],
      ['经历', page.getByText('本科在读，2028 届。')],
      ['AI 对我的评价', page.getByAltText(/Claude Opus 读完/)],
      ['相册', page.getByAltText('生图：和荧的合照', { exact: true })],
      ['提问墙', page.getByRole('heading', { name: '提问墙', exact: true })],
      ['联系', page.getByRole('link', { name: '2837619550@qq.com' })],
    ];
    for (const [name, locator] of visibleContent) {
      const section = page.getByRole('region', { name, exact: true });
      await expect(section).toBeVisible();
      await locator.scrollIntoViewIfNeeded();
      await expect(locator).toBeInViewport();
    }
    await expect(
      page.getByAltText('Claude Code 本地会话用量热力图，2026 年 5 月起逐月变深'),
    ).toHaveJSProperty('naturalWidth', 1249);
  });
});

for (const width of [320, 390, 768, 1024, 1440]) {
  test(`${width}px 无页面横向滚动`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    await page.goto('/');
    await expect(page.locator('.kd')).toHaveAttribute('data-mode', width >= 900 ? 'paged' : 'free');
    const scrollWidth = await page.evaluate(() => document.documentElement.scrollWidth);
    expect(scrollWidth).toBeLessThanOrEqual(width);
    if (width === 390) {
      await page.goto('/#ai');
      await expect(page.locator('#ai')).toBeInViewport();
      await page.goto('/#contact');
      await expect(page.locator('#contact')).toBeInViewport();
    }
  });
}

test('减少动效模式下通过 axe 的 WCAG A／AA 检查', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/');
  for (const id of sections) {
    if (id !== 'hero') {
      await page.goto(`/#${id}`);
      await expect(page.locator(`#${id}`)).toBeInViewport();
    }
    // 顶栏换页时颜色、位置有一小段过渡，等顶栏里的过渡都结束再查对比度
    // （getAnimations 会先算一遍样式，刚触发的过渡也算在内）
    if (id !== 'hero') await expect(page.locator('.kd')).toHaveAttribute('data-nav', '');
    await page
      .locator('.kd-navwrap')
      .evaluate((nav) =>
        Promise.allSettled(nav.getAnimations({ subtree: true }).map((a) => a.finished)),
      );
    const results = await new AxeBuilder({ page })
      .withTags(['wcag2a', 'wcag2aa', 'wcag21aa'])
      .analyze();
    expect(
      results.violations.map(({ id, nodes }) => ({
        id,
        nodes: nodes.map((node) => ({ target: node.target, summary: node.failureSummary })),
      })),
      id,
    ).toEqual([]);
  }
});

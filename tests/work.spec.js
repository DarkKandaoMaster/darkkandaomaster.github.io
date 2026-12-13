import { test, expect } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';

// 宽屏（默认 1440x1000）是一屏一页的翻页：0 封面、1 QuickSay、2 LineHush、3–8「还有这些」的六个面板
const LAST = 8;

// 翻到第 n 步并等翻页动画走完：舞台停在第 min(n, 3) 屏，当前面板归位
async function settled(page, n) {
  await expect(page.locator('.kd')).toHaveAttribute('data-page', String(n));
  await expect
    .poll(() =>
      page.evaluate((step) => {
        const ty = new DOMMatrixReadOnly(
          getComputedStyle(document.querySelector('[data-stage]')).transform,
        ).m42;
        const row = Math.min(step, 3);
        const panels = [...document.querySelectorAll('.kd-pnl')];
        const panel = step >= 3 ? getComputedStyle(panels[step - 3]).transform : 'none';
        return Math.abs(ty + row * innerHeight) < 0.5 && panel === 'none';
      }, n),
    )
    .toBe(true);
}

// 当前这一步里可见的文字、卡片、按钮都完整地在视口里
async function contentInView(page, n) {
  const outside = await page.evaluate((step) => {
    const kd = document.querySelector('.kd');
    const pages = [...kd.querySelectorAll('[data-page]')];
    const roots = [pages[step]];
    if (step >= 3) roots.push(...document.querySelectorAll('.kd-more-hd > *, .kd-fbar, .kd-foot'));
    const bad = [];
    for (const root of roots) {
      for (const el of [root, ...root.querySelectorAll('*')]) {
        if (el.closest('svg') || el.closest('[aria-hidden="true"]')) continue;
        const own = [...el.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim());
        if (!own && !el.matches('.kd-rc, .kd-demo, .kd-btn, img')) continue;
        const style = getComputedStyle(el);
        if (style.display === 'none' || style.visibility === 'hidden') continue;
        const r = el.getBoundingClientRect();
        if (!r.width || !r.height) continue;
        if (
          r.left < -0.5 ||
          r.top < -0.5 ||
          r.right > innerWidth + 0.5 ||
          r.bottom > innerHeight + 0.5
        )
          bad.push((el.textContent || el.tagName).trim().slice(0, 20));
      }
    }
    return bad;
  }, n);
  expect(outside, `第 ${n} 步`).toEqual([]);
}

// 做一次输入翻到第 n 步。上一次翻页的动画没走完时输入会被忽略，所以没翻就再来一次
async function turn(page, n, input) {
  await expect(async () => {
    await input();
    await expect(page.locator('.kd')).toHaveAttribute('data-page', String(n), { timeout: 400 });
  }).toPass();
  await settled(page, n);
}
const wheelTo = (page, n, dx, dy) => turn(page, n, () => page.mouse.wheel(dx, dy));
const press = (page, n, key) => turn(page, n, () => page.keyboard.press(key));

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
  await expect(page.locator('.kd')).toHaveAttribute('data-mode', 'paged');

  await press(page, 1, 'PageDown');
  await expect(
    page.getByRole('heading', { level: 2, name: 'QuickSay', exact: true }),
  ).toBeVisible();
  await press(page, 2, 'PageDown');
  await expect(
    page.getByRole('heading', { level: 2, name: 'LineHush', exact: true }),
  ).toBeVisible();
  await expect
    .poll(() =>
      page
        .locator('img')
        .evaluateAll((images) => images.every((img) => img.complete && img.naturalWidth > 0)),
    )
    .toBe(true);
  expect(errors).toEqual([]);
});

test.describe('宽屏翻页', () => {
  test('滚轮一格翻一步：向下 8 次到底，纸飞机降落，再向上回到封面', async ({ page }) => {
    await page.goto('/work.html');
    await page.mouse.move(720, 500);
    await settled(page, 0);
    for (let n = 1; n <= LAST; n++) await wheelTo(page, n, 0, 120);
    await expect(page.locator('[data-plane]')).toHaveAttribute('data-landed', '');
    await expect(page.locator('[data-foot]')).toHaveAttribute('data-landed', '');
    for (let n = LAST - 1; n >= 0; n--) await wheelTo(page, n, 0, -120);
    await expect(page.locator('[data-plane]')).not.toHaveAttribute('data-landed', '');
  });

  test('键盘翻页：PageDown、End、Home，面板上 ← → 左右翻', async ({ page }) => {
    await page.goto('/work.html');
    await settled(page, 0);
    await press(page, 1, 'PageDown');
    await press(page, LAST, 'End');
    await press(page, 7, 'ArrowLeft');
    await press(page, 6, 'ArrowLeft');
    await press(page, 7, 'ArrowRight');
    await press(page, 0, 'Home');
    // 第 3 步按 ← 不会竖着翻回 LineHush
    await page.goto('/work.html#skills');
    await settled(page, 3);
    await page.keyboard.press('ArrowLeft');
    await expect(page.locator('.kd')).toHaveAttribute('data-page', '3');
  });

  test('面板上横向滚动（触控板左右滑）也能翻', async ({ page }) => {
    await page.goto('/work.html#skills');
    await page.mouse.move(720, 500);
    await settled(page, 3);
    await wheelTo(page, 4, 120, 0);
    await wheelTo(page, 5, 120, 0);
    await wheelTo(page, 4, -120, 0);
  });

  test('点标签条翻到对应的组，高亮跟着当前面板走，其余面板不在屏幕上', async ({ page }) => {
    await page.goto('/work.html#skills');
    await settled(page, 3);
    const tabs = page.locator('[data-fbar] [data-f]');
    await expect(page.locator('[data-f="all"]')).toBeHidden();
    for (const [key, step] of [
      ['school', 8],
      ['patch', 5],
      ['pr', 7],
      ['skill', 3],
    ]) {
      await turn(page, step, () => page.locator(`[data-f="${key}"]`).click());
      await expect(page.locator(`[data-f="${key}"]`)).toHaveAttribute('aria-pressed', 'true');
      await expect(tabs.and(page.locator('[aria-pressed="true"]'))).toHaveCount(1);
      const panels = page.locator('.kd-pnl');
      for (let i = 0; i < 6; i++) {
        if (i + 3 === step) await expect(panels.nth(i)).toBeInViewport({ ratio: 1 });
        else await expect(panels.nth(i)).not.toBeInViewport();
      }
    }
    // 第 4 步（Skill 的第二屏）仍然高亮 Skill，第 6 步高亮补丁和脚本
    await press(page, 4, 'ArrowRight');
    await expect(page.locator('[data-f="skill"]')).toHaveAttribute('aria-pressed', 'true');
    await press(page, 5, 'ArrowRight');
    await press(page, 6, 'ArrowRight');
    await expect(page.locator('[data-f="patch"]')).toHaveAttribute('aria-pressed', 'true');
  });

  test('封面的三个目录直接翻到对应的步，重复点也有效', async ({ page }) => {
    for (const [name, step] of [
      ['QuickSay', 1],
      ['LineHush', 2],
      ['还有这些', 3],
    ]) {
      await page.goto('/work.html');
      await settled(page, 0);
      const link = page.getByRole('navigation', { name: '本页目录' }).getByRole('link', { name });
      await link.click();
      await settled(page, step);
      await expect(page).not.toHaveURL(/#/);
    }
    await page.goto('/work.html');
    await settled(page, 0);
    const toc = page.getByRole('navigation', { name: '本页目录' });
    await toc.getByRole('link', { name: 'LineHush' }).click();
    await settled(page, 2);
    await press(page, 0, 'Home');
    await toc.getByRole('link', { name: 'LineHush' }).click();
    await settled(page, 2);
  });

  for (const [id, step] of [
    ['quicksay', 1],
    ['linehush', 2],
    ['skills', 3],
    ['scripts', 6],
  ]) {
    test(`直接打开 #${id} 落在第 ${step} 步`, async ({ page }) => {
      await page.goto(`/work.html#${id}`);
      await settled(page, step);
      await expect(page.locator(`#${id}`)).toBeInViewport();
      if (id === 'scripts') await expect(page.locator('#scripts .kd-tree-r li')).toHaveCount(11);
    });
  }

  test('每一步进场后内容可见、完整在视口里，统计数字数到最终值，页面没有滚动条', async ({
    page,
  }) => {
    await page.goto('/work.html');
    const pages = page.locator('.kd [data-page]');
    await expect(pages).toHaveCount(9);
    for (let n = 0; n <= LAST; n++) {
      if (n) await press(page, n, 'PageDown');
      const current = pages.nth(n);
      if (n === 0) {
        await expect(current).toHaveAttribute('data-in', '1');
        await expect(current.locator('.kd-toc a').last()).toHaveCSS('opacity', '1');
      } else {
        await expect(current.locator('[data-rv]').first()).toHaveAttribute('data-in', '1');
        await expect(current.locator('[data-rv]').last()).toHaveCSS('opacity', '1');
      }
      if (n === 1)
        await expect(page.locator('#quicksay .kd-stats dd')).toHaveText(['82', '1262', 'v2.2.0']);
      if (n === 2) await expect(page.locator('#linehush .kd-stats dd')).toHaveText('6');
      if (n >= 3) await expect(page.locator('#skills .kd-more-sub')).toBeVisible();
      await contentInView(page, n);
      const [sw, sh, iw, ih] = await page.evaluate(() => [
        document.documentElement.scrollWidth,
        document.documentElement.scrollHeight,
        innerWidth,
        innerHeight,
      ]);
      expect(sw).toBeLessThanOrEqual(iw);
      expect(sh).toBeLessThanOrEqual(ih);
    }
  });

  test('Tab 进到看不见的面板时翻过去', async ({ page }) => {
    await page.goto('/work.html#skills');
    await settled(page, 3);
    // 第 3 步的最后一张卡片之后，Tab 进到第 4 步（Skill 的四张小卡）
    await page.locator('.kd-pnl').nth(0).locator('.kd-rc').last().focus();
    await page.keyboard.press('Tab');
    await expect(page.locator('.kd')).toHaveAttribute('data-page', '4');
    await expect(page.locator('.kd-pnl').nth(1).locator('.kd-rc').first()).toBeFocused();
    await expect(page.locator('.kd-pnl').nth(1)).toBeInViewport({ ratio: 1 });
  });

  test('翻到某一步后把窗口变窄再变宽，回到同一步', async ({ page }) => {
    // 一共要一步步翻 19 次，默认的 30 秒不够
    test.slow();
    for (const n of [5, 6, LAST]) {
      await page.setViewportSize({ width: 1512, height: 860 });
      await page.goto('/work.html');
      await settled(page, 0);
      for (let k = 1; k <= n; k++) await press(page, k, 'PageDown');
      await page.setViewportSize({ width: 1000, height: 800 });
      await expect(page.locator('.kd')).toHaveAttribute('data-mode', 'free');
      await page.setViewportSize({ width: 1512, height: 860 });
      await expect(page.locator('.kd')).toHaveAttribute('data-mode', 'paged');
      await expect(page.locator('.kd'), `第 ${n} 步`).toHaveAttribute('data-page', String(n));
    }
  });

  test('降落时航线不从最后一屏的卡片后面穿过', async ({ page }) => {
    for (const [width, height] of [
      [1366, 650],
      [1280, 640],
    ]) {
      await page.setViewportSize({ width, height });
      await page.goto('/work.html');
      await settled(page, 0);
      await press(page, LAST, 'End');
      await expect(page.locator('[data-plane][data-landed]')).toHaveCount(1);
      // 沿航线每 3px 取一个点，算到屏幕上各张卡片（圆角矩形）的有符号距离，里面为负
      const min = await page.evaluate(() => {
        const path = document.querySelector('[data-flown]');
        const m = path.getScreenCTM();
        const L = path.getTotalLength();
        const cards = [...document.querySelectorAll('.kd-rc')]
          .map((c) => ({
            r: c.getBoundingClientRect(),
            rad: parseFloat(getComputedStyle(c).borderTopLeftRadius) || 0,
          }))
          .filter((c) => c.r.width && c.r.right > 0 && c.r.left < innerWidth);
        const sd = (px, py, c) => {
          const cx = (c.r.left + c.r.right) / 2,
            cy = (c.r.top + c.r.bottom) / 2;
          const qx = Math.abs(px - cx) - (c.r.width / 2 - c.rad),
            qy = Math.abs(py - cy) - (c.r.height / 2 - c.rad);
          return (
            Math.hypot(Math.max(qx, 0), Math.max(qy, 0)) + Math.min(Math.max(qx, qy), 0) - c.rad
          );
        };
        let min = Infinity;
        for (let l = 0; l <= L; l += 3) {
          const p = path.getPointAtLength(l);
          const x = p.x * m.a + p.y * m.c + m.e,
            y = p.x * m.b + p.y * m.d + m.f;
          if (x < 0 || x > innerWidth || y < 0 || y > innerHeight) continue;
          for (const c of cards) min = Math.min(min, sd(x, y, c));
        }
        return { cards: cards.length, min };
      });
      expect(min.cards, `${width}x${height}`).toBe(4);
      expect(min.min, `${width}x${height}`).toBeGreaterThanOrEqual(8);
    }
  });

  test('窗口够高时左下角大头至少露出 50px 宽', async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto('/work.html');
    await settled(page, 0);
    await press(page, 1, 'PageDown');
    await expect
      .poll(() =>
        page.locator('.kd-pat img').evaluate((img) => {
          const r = img.getBoundingClientRect();
          return Math.min(r.right, innerWidth) - Math.max(r.left, 0);
        }),
      )
      .toBeGreaterThanOrEqual(50);
  });
});

test.describe('窄屏长页面', () => {
  test.use({ viewport: { width: 1024, height: 800 } });

  test('筛选项显示对应的仓库卡片', async ({ page }) => {
    await page.goto('/work.html#skills');
    await expect(page.locator('.kd')).toHaveAttribute('data-mode', 'free');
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

  test('减少动效时符合 axe 的 WCAG A 和 AA 检查', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.goto('/work.html');
    await expect(page.locator('.kd')).toHaveAttribute('data-mode', 'free');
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
});

test('禁用 JavaScript 后仍显示两张主推作品卡、所有仓库卡和目录树', async ({ browser, baseURL }) => {
  const context = await browser.newContext({ baseURL, javaScriptEnabled: false });
  try {
    const page = await context.newPage();
    await page.goto('/work.html');
    for (const path of ['#quicksay', '#linehush']) {
      const section = page.locator(path);
      await expect(section.getByRole('heading', { level: 2 })).toBeVisible();
      await expect(section.locator('.kd-demo')).toBeVisible();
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

test('翻页时减少动效也符合 axe 的 WCAG A 和 AA 检查', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/work.html');
  await expect(page.locator('.kd')).toHaveAttribute('data-mode', 'paged');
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

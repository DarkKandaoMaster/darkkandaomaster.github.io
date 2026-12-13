import { test, expect } from '@playwright/test';

test.use({ viewport: { width: 1440, height: 900 } });

test('主导航依次显示首页、作品、房间，并能在三页间往返', async ({ page }) => {
  await page.goto('/#hello');
  const nav = page.getByRole('navigation', { name: '主导航' });
  await expect(nav).toBeVisible();
  await expect(nav.getByRole('link')).toHaveText(['首页', '作品', '房间']);

  // CI 的机器慢，换页给足时间
  await nav.getByRole('link', { name: '作品', exact: true }).click();
  await expect(page).toHaveURL(/\/work\.html$/, { timeout: 20000 });
  await expect(page.locator('h1')).toHaveText('作品');

  await nav.getByRole('link', { name: '房间', exact: true }).click();
  await expect(page).toHaveURL(/\/room\.html$/, { timeout: 20000 });
  await expect(page.locator('h1')).toHaveText('砍刀的房间');

  await expect(nav).toHaveCSS('opacity', '1');
  await nav.getByRole('link', { name: '首页', exact: true }).click();
  await expect(page).toHaveURL(new URL('/', page.url()).href);
});

test('从房间推门进入小屋，再从小屋返回 3D 房间', async ({ page }) => {
  await page.goto('/room.html');
  const visibleDoor = page.locator('a.rm-door:visible, a.rm-doorbtn:visible').first();
  // 门是 3D 场景里的热点，只在浏览器有 WebGL 时出现；有没有 WebGL 看运行环境（无 GPU 的机器常常没有），
  // 所以先等「门出现」或「页面判定没有 WebGL」二者之一，只有后者才直接打开门的地址。
  const noWebgl = page.locator('.kd.no-webgl');
  await expect(visibleDoor.or(noWebgl)).toBeVisible();
  if (!(await noWebgl.count())) {
    // 3D 房间的鼠标点击由画布处理，门的链接可以用键盘打开。
    await visibleDoor.press('Enter');
  } else {
    const href = await page.locator('a.rm-door').getAttribute('href');
    await page.goto(new URL(href, page.url()).href);
  }
  await expect(page).toHaveURL(/\/dorm\.html$/);
  await expect(page.locator('h1')).toHaveText('推门之后');

  await page.getByRole('link', { name: /回(?:到)? 3D 房间/ }).click();
  await expect(page).toHaveURL(/\/room\.html$/);
});

// 1440x900 是作品页的翻页模式：锚点所在的那一步（#skills 是第 3 步，#scripts 在第 6 步）
for (const [id, step] of [
  ['quicksay', '1'],
  ['linehush', '2'],
  ['skills', '3'],
  ['scripts', '6'],
]) {
  test(`直接打开作品页锚点 #${id} 时对应段落进入视口`, async ({ page }) => {
    await page.goto(`/work.html#${id}`);
    await expect(page.locator('.kd')).toHaveAttribute('data-page', step);
    await expect(page.locator(`#${id}`)).toBeInViewport();
  });
}

for (const [id, number] of [
  ['exp', '2'],
  ['contact', '6'],
]) {
  test(`直接打开首页锚点 #${id} 时定位到第 ${number} 页`, async ({ page }) => {
    await page.goto(`/#${id}`);
    await expect(page.locator('.kd')).toHaveAttribute('data-page', number);
  });
}

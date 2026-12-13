// 博客页的顶栏时钟和滚动分隔线。没有 JavaScript 时，页面内容照样完整可读。
(() => {
  // 湖州（北京时间）的当前时间
  const clocks = document.querySelectorAll('[data-clock]');
  if (clocks.length) {
    const format = new Intl.DateTimeFormat('zh-CN', {
      timeZone: 'Asia/Shanghai',
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
    });
    const tick = () => {
      const now = new Date();
      for (const clock of clocks) {
        clock.textContent = format.format(now);
        clock.dateTime = now.toISOString();
      }
    };
    tick();
    setInterval(tick, 15000);
  }

  // 顶栏滚动后出现分隔线
  const topbar = document.querySelector('.topbar');
  if (topbar) {
    const onScroll = () => topbar.classList.toggle('is-scrolled', scrollY > 8);
    onScroll();
    addEventListener('scroll', onScroll, { passive: true });
  }
})();

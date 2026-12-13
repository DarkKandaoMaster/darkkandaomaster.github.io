// 几个页面共用的小功能。

// 右上角胶囊导航：底色气泡跟着鼠标/焦点移到链接下面，离开后回到当前页
export function bindNav(nav) {
  const bubble = nav.querySelector('[data-nav-bubble]');
  const current = nav.querySelector('a[aria-current="page"]');
  const bubbleTo = (el) => {
    if (!bubble || !el) return;
    bubble.style.width = el.offsetWidth + 'px';
    bubble.style.transform = 'translate3d(' + el.offsetLeft + 'px,0,0)';
    bubble.style.opacity = '1';
  };
  const resetBubble = () => bubbleTo(current);
  nav.querySelectorAll('a').forEach((el) => {
    el.addEventListener('mouseenter', () => bubbleTo(el));
    el.addEventListener('focus', () => bubbleTo(el));
  });
  nav.addEventListener('mouseleave', resetBubble);
  nav.addEventListener('focusout', (e) => {
    if (!nav.contains(e.relatedTarget)) resetBubble();
  });
  resetBubble();
}

// 左下角摸头：每点一下轮着说 lines 里的一句，2.8 秒后气泡收起
export function bindPat(button, bubble, lines) {
  let pats = 0,
    timer;
  button.addEventListener('click', () => {
    bubble.textContent = lines[pats % lines.length];
    pats += 1;
    bubble.hidden = false;
    button.dataset.k = button.dataset.k === 'a' ? 'b' : 'a';
    clearTimeout(timer);
    timer = setTimeout(() => {
      bubble.hidden = true;
    }, 2800);
  });
}

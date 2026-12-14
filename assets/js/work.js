import { Paged } from './paged.js';
import { bindNav, bindPat } from './common.js';

const patLines = [
  '欢迎来玩～',
  '上面的按钮可以筛选。',
  '房间里有一扇门，点开看看。',
  'DarkKandaoMaster是最强的！！',
];

// 宽屏翻页一共 9 步：0 封面、1 QuickSay、2 LineHush、3–8 是「还有这些」这一屏里的六个面板。
// 面板依次属于哪一组（标签条高亮哪个），以及每组的第一个面板是第几步
const panelGroups = ['skill', 'skill', 'patch', 'patch', 'pr', 'school'];
const groupStep = { skill: 3, patch: 5, pr: 7, school: 8 };
// 「还有这些」所在的那一屏（舞台第 4 屏，下标 3）；第一个面板也是第 3 步
const MORE = 3;
const LAST = 8;

class WorkPage extends Paged {
  constructor(root) {
    super(root);
    // 进场的元素（拿到 data-in 后归位）：和窄屏长页面原来盯着的一样
    this.rv = '[data-rv],[data-io],[data-stats]';
    this.groups = this.q('.kd-groups');
    this.filterBar = this.q('[data-fbar]');
    this.filterBubble = this.q('[data-fbubble]');
    this.filterButtons = this.qa('[data-f]', this.filterBar);
    this.filterWrap = this.q('.kd-fwrap');
    this.patButton = this.q('.kd-pat');
    this.patBubble = this.q('.kd-bubble');
    this.skills = this.q('#skills');
    this.footer = this.q('.kd-footer');
    this.foot = this.q('[data-foot]');
    this.plane = this.q('[data-plane]');
    this.rwBar = this.q('[data-rwbar]');
    this.panels = this.pages.slice(MORE);
    // 「还有这些」这一屏上不属于任何面板、一直钉着的部分：标题、标签条、跑道线、页脚
    this.pinned = [...this.qa(this.rv, this.skills), ...this.qa(this.rv, this.footer)].filter(
      (el) => this.stepOf(el) < 0 && !this.pages.some((pg) => el.contains(pg)),
    );

    this.selectedFilter = 'all';
    this.tabKey = 'skill';
    this.panel = MORE;
    this.hAnim = null;
    this.generation = 'a';
    this.counted = new Set();
    this.rot = 0;
    this.flip = 1;
    this.lastS = 0;
    this.land = 0;
    this.lastMode = '';

    this.layout();
    this.bindEvents();
    if (this.mode === 'paged') this.openHash();
    this.introOn = !this.reduced;
    this.t0 = performance.now() + 420;
    requestAnimationFrame(() => {
      this.root.dataset.go = '1';
      this.q('[data-navwrap]').dataset.go = '1';
    });
    document.fonts.ready.then(() => this.scheduleLayout());
    this.kick();
  }

  bindEvents() {
    bindNav(this.q('.kd-nav'));
    if (!this.reduced) this.setupPointerEffects();

    for (const button of this.filterButtons) {
      button.disabled = false;
      button.addEventListener('click', () => this.pickTab(button.dataset.f));
    }
    this.filterBubbleTo(true);

    this.patButton.disabled = false;
    bindPat(this.patButton, this.patBubble, patLines);

    // 键盘进入卡片或操作区时，一并揭开包住焦点的进场层
    this.root.addEventListener('focusin', (event) => {
      if (!event.target.matches(':focus-visible')) return;
      for (let el = event.target; el && el !== this.root; el = el.parentElement) {
        if (el.matches(this.rv)) this.show(el);
      }
    });

    super.bindEvents();
  }

  setupPointerEffects() {
    for (const demo of this.qa('.kd-demo')) {
      demo.addEventListener(
        'pointermove',
        (event) => {
          const rect = demo.getBoundingClientRect();
          demo.style.setProperty(
            '--rx',
            (((event.clientX - rect.left) / rect.width) * 2 - 1).toFixed(3),
          );
          demo.style.setProperty(
            '--ry',
            (((event.clientY - rect.top) / rect.height) * 2 - 1).toFixed(3),
          );
        },
        { passive: true },
      );
      demo.addEventListener('pointerleave', () => {
        demo.style.setProperty('--rx', '0');
        demo.style.setProperty('--ry', '0');
      });
    }
    for (const card of this.qa('.kd-rc')) {
      card.addEventListener(
        'pointermove',
        (event) => {
          const rect = card.getBoundingClientRect();
          card.style.setProperty('--sx', Math.round(event.clientX - rect.left) + 'px');
          card.style.setProperty('--sy', Math.round(event.clientY - rect.top) + 'px');
        },
        { passive: true },
      );
    }
  }

  /* ---------- 标签条：窄屏时是筛选，翻页时是面板导航 ---------- */
  filterBubbleTo(still = false) {
    const key = this.mode === 'paged' ? this.tabKey : this.selectedFilter;
    const button = this.filterButtons.find((item) => item.dataset.f === key);
    if (!button) return;
    if (still) this.filterBar.dataset.still = '1';
    this.filterBubble.style.width = button.offsetWidth + 'px';
    this.filterBubble.style.height = button.offsetHeight + 'px';
    this.filterBubble.style.transform = `translate3d(${button.offsetLeft}px,${button.offsetTop}px,0)`;
    this.filterBubble.style.opacity = '1';
    if (still)
      requestAnimationFrame(() => requestAnimationFrame(() => delete this.filterBar.dataset.still));
  }

  pickTab(key) {
    if (this.mode !== 'paged') {
      this.pickFilter(key);
      return;
    }
    if (this.anim || !groupStep[key]) return;
    this.go(groupStep[key]);
  }

  // 翻页时高亮当前面板所属的组
  tabTo(key) {
    this.tabKey = key;
    for (const button of this.filterButtons) {
      button.setAttribute('aria-pressed', String(button.dataset.f === key));
    }
    this.filterBubbleTo();
  }

  selectFilter(key) {
    this.selectedFilter = key;
    this.groups.dataset.sw = '1';
    for (const button of this.filterButtons) {
      button.setAttribute('aria-pressed', String(button.dataset.f === key));
    }
    this.filterBubbleTo();
  }

  showFilter(key) {
    this.generation = this.generation === 'a' ? 'b' : 'a';
    for (const group of this.groups.children) {
      group.dataset.show = key === 'all' || group.dataset.group === key ? 'y' : 'n';
      group.dataset.k = this.generation;
    }
    this.groups.dataset.phase = 'in';
    this.scheduleLayout();
  }

  pickFilter(key) {
    if (key === this.selectedFilter) return;
    clearTimeout(this.filterTimer);
    this.selectFilter(key);
    const swap = () => {
      this.showFilter(key);
      if (this.skills.getBoundingClientRect().top < -60) {
        this.skills.scrollIntoView({
          behavior: this.reduced ? 'instant' : 'smooth',
          block: 'start',
        });
      }
    };
    if (this.reduced) {
      swap();
    } else {
      this.groups.dataset.phase = 'out';
      this.filterTimer = setTimeout(swap, 330);
    }
  }

  // 回到「全部」、四组都显示，不播筛选的出入场（切换翻页和长页面时用）
  resetFilter() {
    clearTimeout(this.filterTimer);
    this.selectedFilter = 'all';
    for (const button of this.filterButtons) {
      button.setAttribute('aria-pressed', String(button.dataset.f === 'all'));
    }
    for (const group of this.groups.children) group.dataset.show = 'y';
    this.groups.dataset.phase = 'in';
    this.groups.dataset.sw = '0';
  }

  showScriptsAnchor() {
    if (location.hash !== '#scripts') return;
    const scripts = this.q('#scripts');
    const compatible = this.selectedFilter === 'all' || this.selectedFilter === 'patch';
    if (compatible && scripts.closest('[data-show]').dataset.show === 'y') return;
    clearTimeout(this.filterTimer);
    const key = compatible ? this.selectedFilter : 'all';
    this.selectFilter(key);
    this.showFilter(key);
    scripts.scrollIntoView();
  }

  // 地址里的 #id：翻页时翻到它所在的那一步（#skills 是第一个面板）；长页面交给浏览器，#scripts 另外保证筛选能看到它
  openHash() {
    if (this.mode !== 'paged') {
      this.showScriptsAnchor();
      return;
    }
    const id = decodeURIComponent(location.hash.slice(1));
    const el = id ? document.getElementById(id) : null;
    if (!el || !this.root.contains(el)) return;
    const i = this.stepOf(el);
    if (i >= 0) this.go(i, true);
    else {
      const first = this.pages.findIndex((pg) => el.contains(pg));
      if (first >= 0) this.go(first, true);
    }
  }

  // 元素在第几步里（不在任何一步里、或者包着好几步，返回 -1）
  stepOf(el) {
    return this.pages.findIndex((pg) => pg.contains(el));
  }

  /* ---------- 进场 ---------- */
  show(el) {
    if (!el.hasAttribute('data-in')) el.setAttribute('data-in', '1');
    if (el.hasAttribute('data-stats')) this.countUp(el);
    this.io?.unobserve(el);
  }

  countUp(element, quick = false) {
    if (this.counted.has(element)) return;
    this.counted.add(element);
    if (this.reduced || quick) return;
    const quickSay = element.dataset.stats === 'qsE';
    const values = element.querySelectorAll('dd');
    const start = performance.now();
    const step = () => {
      const progress = Math.min(1, (performance.now() - start) / 1800);
      const eased = 1 - Math.pow(1 - progress, 4);
      if (quickSay) {
        values[0].textContent = Math.round(82 * eased);
        values[1].textContent = Math.round(1262 * eased);
        values[2].textContent = `v${Math.round(2 * Math.min(1, eased * 1.25))}.${Math.round(2 * eased)}.0`;
      } else {
        values[0].textContent = Math.round(6 * eased);
      }
      if (progress < 1) requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  }

  // 长页面：元素露出 20%，或露出 20% 视口高度时，只播放一次进场
  setupObserver() {
    if (this.io) return;
    if (!window.IntersectionObserver) {
      this.qa(this.rv).forEach((el) => this.show(el));
      return;
    }
    this.io = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (
            entry.isIntersecting &&
            (entry.intersectionRatio >= 0.199 || entry.intersectionRect.height >= innerHeight * 0.2)
          ) {
            this.show(entry.target);
          }
        }
      },
      { threshold: Array.from({ length: 21 }, (_, index) => index / 100) },
    );
    this.qa(this.rv).forEach((el) => {
      if (!el.hasAttribute('data-in')) this.io.observe(el);
    });
  }

  revealAll() {
    this.qa(this.rv).forEach((el) => this.show(el));
  }

  // 翻页：这一步自己（封面带 data-io）、所在的组、「还有这些」钉住的部分一起进场；统计数字跟着数上去。
  // 快速连翻一闪而过的步（quick）直接显示，两帧后拿掉 data-quick，卡片的悬停过渡照常
  reveal(i, quick = false) {
    const pg = this.pages[i];
    if (!pg || this.seen[i]) return;
    super.reveal(i, quick);
    if (pg.matches(this.rv)) pg.setAttribute('data-in', '1');
    const group = pg.closest('.kd-grp');
    if (group) group.setAttribute('data-in', '1');
    if (i >= MORE && !quick) this.showPinned();
    this.qa('[data-stats]', pg).forEach((el) => this.countUp(el, quick));
    if (quick)
      requestAnimationFrame(() => requestAnimationFrame(() => pg.removeAttribute('data-quick')));
  }

  showPinned() {
    this.pinned.forEach((el) => el.setAttribute('data-in', '1'));
  }

  /* ---------- 翻页的钩子 ---------- */
  fits(iw, ih) {
    return iw >= 1200 && ih >= 640;
  }

  // 长页面里改窗口大小、又没跨过翻页的阈值时，照旧等停下来 90ms 再重排
  // （截整页图时浏览器会临时把窗口改成别的尺寸再改回来，立刻重排会让纸飞机的角度晃一下）
  layout() {
    if (this.lastMode === 'free' && !this.settle && !this.fits(innerWidth, innerHeight)) {
      this.scheduleLayout();
      return;
    }
    super.layout();
  }

  scheduleLayout() {
    clearTimeout(this.layoutTimer);
    this.layoutTimer = setTimeout(() => {
      this.settle = true;
      this.layout();
      this.settle = false;
      this.kick();
    }, 90);
  }

  // 窗口变宽切回翻页时，长页面已经按新宽度重排过，按滚动位置现量会落到别的区块；
  // 所以用 onFrame 在版面宽度没变时记下的那一步
  pageAt() {
    return this.freeStep || this.nearestStep();
  }

  // free 模式下现在看到的是哪一步：上边离窗口顶部最近的那个区块（筛掉的组 display: none，不算）；
  // 滚到页面最底时最后一块的上边到不了窗口顶部，直接算最后一块
  nearestStep() {
    if (scrollY + innerHeight >= document.documentElement.scrollHeight - 2) {
      const shown = this.pages.filter((page) => page.offsetParent !== null);
      if (shown.length) return shown[shown.length - 1];
    }
    let best = null,
      d = Infinity;
    for (const page of this.pages) {
      if (page.offsetParent === null) continue;
      const t = Math.abs(page.getBoundingClientRect().top);
      if (t < d) {
        d = t;
        best = page;
      }
    }
    return best;
  }

  beforeReveal(mode) {
    const root = this.root,
      W = this.W;
    if (mode === 'paged') {
      // 左下角大头按左边空白定大小（同首页的规则），再限制它不伸进内容栏
      const cl = Math.max(40, (W - 1320) / 2 + 40);
      let ms = W < 1360 ? this.clamp(cl + 16, 64, 96) : this.clamp(cl + 16, 96, 136);
      ms = Math.min(ms, Math.floor(cl + 18));
      // 窄窗口里上面这条会把大头压到只露一条边；窗口够高时左下角有空，至少露出个头
      if (this.ph >= 720) ms = Math.max(ms, 76);
      root.style.setProperty('--ms', ms + 'px');
      if (this.lastMode !== 'paged') {
        this.freeStep = null;
        this.resetFilter();
        root.removeAttribute('data-navhide');
        this.fOff = false;
        this.filterWrap.removeAttribute('data-off');
      }
    } else if (this.lastMode === 'paged') {
      this.resetFilter();
      this.hAnim = null;
      this.panels.forEach((el) => (el.style.transform = ''));
      this.stage.style.transform = '';
      // 切到长页面后引擎把这一步平滑滚到窗口顶部；滚到之前路过的区块不算，先按这一步记
      this.freeStep = this.pages[this.page];
      this.freeHold = performance.now() + 1500;
    }
  }

  afterReveal(mode) {
    if (mode === 'paged') {
      this.root.setAttribute('data-page', String(this.page));
      this.layoutPaged();
      this.tabKey = panelGroups[this.panel - MORE];
      this.tabTo(this.tabKey);
    } else this.layoutFree();
    this.filterBubbleTo(true);
    this.lastMode = mode;
  }

  turnTo(n, from, instant) {
    // 「还有这些」的两个面板之间：当前面板向左（往回翻向右）整屏推出去，目标面板从另一边推进来；
    // 跨竖横（比如封面直接到最后一步）时目标面板直接就位，只做竖向翻页
    this.hAnim =
      !instant && !this.reduced && n >= MORE && from >= MORE && n !== from ? { from, to: n } : null;
    if (n >= MORE) {
      this.panel = n;
      this.tabTo(panelGroups[n - MORE]);
    }
    return n;
  }

  arrive(n) {
    this.hAnim = null;
    if (n >= MORE) this.showPinned();
  }

  // 竖向：舞台按「行」平移（第 3–8 步都在第 4 屏）；跨竖横的翻页用整段动画的进度，竖向走满 900ms
  placeStage(p) {
    const a = this.anim;
    let row,
      k = 1;
    if (a && a.to !== a.from) {
      k = this.clamp((p - a.from) / (a.to - a.from), 0, 1);
      const r0 = Math.min(a.from, MORE),
        r1 = Math.min(a.to, MORE);
      row = r0 + (r1 - r0) * k;
    } else row = Math.min(p, MORE);
    this.row = row;
    this.stage.style.transform = 'translate3d(0,' + (-row * this.ph).toFixed(2) + 'px,0)';
    this.placePanels(a ? k : 1);
  }

  // 面板轮播：静止时只有当前面板在屏幕上，其余整屏挪到两边（被这一屏裁掉，仍能用 Tab 进去，进去时翻过去）
  placePanels(k) {
    const W = this.W,
      h = this.hAnim;
    this.panels.forEach((el, j) => {
      const s = j + MORE;
      let x;
      if (h && (s === h.from || s === h.to)) {
        const dir = h.to > h.from ? 1 : -1;
        x = s === h.from ? -dir * k * W : dir * (1 - k) * W;
      } else x = s === this.panel ? 0 : s < this.panel ? -W : W;
      el.style.transform = x ? 'translate3d(' + x.toFixed(1) + 'px,0,0)' : 'none';
    });
  }

  // 根元素翻页后也带 data-page，不能用 closest('[data-page]') 找
  pageOf(el) {
    const i = this.stepOf(el);
    return i >= 0 ? this.pages[i] : null;
  }

  // 「还有这些」钉住的部分（标题、标签条、页脚）拿到焦点：不在这一屏就翻到第 3 步
  focused(el, i) {
    if (i < 0 && (this.skills.contains(el) || this.footer.contains(el)) && this.page < MORE)
      this.go(MORE, true);
  }

  noScroll(t) {
    return super.noScroll(t) || t === this.skills;
  }

  // 面板上横向的滚轮/触控板也翻页：向左滑 = 下一步；第 3 步不往回翻到 LineHush
  wheelAxis(dx, dy) {
    if (this.page >= MORE && Math.abs(dx) > Math.abs(dy))
      return this.page === MORE && dx < 0 ? 0 : dx;
    return dy;
  }

  key(e) {
    const k = e.key;
    if (this.mode === 'paged' && this.page >= MORE && (k === 'ArrowLeft' || k === 'ArrowRight')) {
      const t = e.target;
      if (e.defaultPrevented || e.altKey || e.ctrlKey || e.metaKey || e.shiftKey) return;
      if (t instanceof Element && t.closest('textarea, input, select, [contenteditable]')) return;
      e.preventDefault();
      if (this.anim) return;
      const n = this.page + (k === 'ArrowRight' ? 1 : -1);
      if (n >= MORE && n <= LAST) this.go(n);
      return;
    }
    super.key(e);
  }

  touchEnd() {
    if (this.mode === 'paged' && this.tx0 !== undefined && this.page >= MORE) {
      const dx = this.tx0 - this.tx,
        dy = this.ty0 - this.ty;
      if (Math.abs(dx) > 48 && Math.abs(dx) > Math.abs(dy)) {
        const n = this.page + (dx > 0 ? 1 : -1);
        if (!this.anim && n >= MORE && n <= LAST) this.go(n);
        this.tx0 = undefined;
        return;
      }
    }
    super.touchEnd();
  }

  /* ---------- 版面和航线 ---------- */
  off(el) {
    let x = 0,
      y = 0;
    while (el && el !== this.stage && el !== this.root) {
      x += el.offsetLeft;
      y += el.offsetTop;
      el = el.offsetParent;
    }
    return { x: x, y: y };
  }

  box(el) {
    const o = this.off(el);
    return { x: o.x, y: o.y, w: el.offsetWidth, h: el.offsetHeight };
  }

  // 页脚线上的降落点和降落时亮起的那段线
  landing(foot, pw) {
    const ph = (pw * 0.64 * 272) / 418;
    const lineY = foot.y + 0.5,
      landX = foot.x + foot.w * 0.72;
    const rwEl = this.foot.querySelector('.kd-runway');
    if (rwEl) {
      const rw = Math.round(pw * 0.64 * 2.3);
      rwEl.style.setProperty('--rww', rw + 'px');
      // 这段实线当飞机的影子用：每帧按飞机的位置摆，见 placeShadow
      this.sh = { el: rwEl, x0: foot.x, w: foot.w, y: lineY, rw: rw, d0: ph * 0.3 };
      this.shKey = '';
    }
    return [landX, lineY - ph * 0.3];
  }

  // 翻页：「还有这些」这一屏的跑道线和面板区的上下边（跑道线在副标题下面留出半个缩小后的飞机身）
  layoutPaged() {
    const ph = this.ph,
      W = this.W,
      sec = this.skills;
    const pw = this.plane.offsetWidth;
    this.pw = pw;
    const half = (pw * 0.5 * 272) / 418 / 2;
    const sub = this.q('.kd-more-sub');
    const subB = this.off(sub).y - this.off(sec).y + sub.offsetHeight;
    const rwy = Math.round(subB + half * 0.8);
    sec.style.setProperty('--rwy', rwy + 'px');
    sec.style.setProperty('--pt', Math.round(rwy + half * 0.85 + 2) + 'px');
    sec.style.setProperty('--pb', this.footer.offsetHeight + 'px');

    const B = (sel) => this.box(this.q(sel));
    const title = B('[data-title]');
    const wp1 = B('[data-wp="1"]'),
      wp2 = B('[data-wp="2"]');
    const row1 = B('[data-row="1"]'),
      row2 = B('[data-row="2"]');
    const c1 = [wp1.x + wp1.w / 2, wp1.y + wp1.h / 2],
      c2 = [wp2.x + wp2.w / 2, wp2.y + wp2.h / 2];
    const rw = B('.kd-rwy');
    const rwY = rw.y + 1;
    const landPt = this.landing(B('[data-foot]'), pw);

    // 停靠点：K0 封面标题右侧；K1、K2 两栏中间竖线上、圆点下方；K3–K8 跑道线从左到右（最后一个面板正好到头）；
    // K9 页脚线上，不对应哪一步：到最后一步停稳后自己接着飞下去（见 placePlane 的 land）
    const sx = Math.max(title.x + title.w + 150, W * 0.58),
      sy = title.y + title.h * 0.52;
    const dk = wp1.h / 2 + 10 + pw * 0.36;
    const K = [
      [sx, sy],
      [c1[0], c1[1] + dk],
      [c2[0], c2[1] + dk],
    ];
    for (let s = 0; s < 6; s++) K.push([rw.x + (rw.w * s) / 5, rwY]);
    const r1b = row1.y + row1.h,
      r2b = row2.y + row2.h;
    const lane = Math.min(W - 22, Math.max((W + rw.x + rw.w) / 2, rw.x + rw.w + 40));
    const sweepY = Math.min(3 * ph - 6, Math.max(r2b + 26, 3 * ph - 40));
    const pts = [
      { p: K[0], k: 0 },
      { p: [Math.min(W - 160, sx + W * 0.085), sy + (ph - sy) * 0.6] },
      { p: [c1[0] + 64, c1[1] - 82] },
      { p: c1, v: 1, wp: 0 },
      { p: K[1], k: 1, v: 1 },
      { p: [c1[0], r1b - 24], v: 1 },
      { p: [(c1[0] + c2[0]) / 2, (r1b + row2.y) / 2] },
      { p: c2, v: 1, wp: 1 },
      { p: K[2], k: 2, v: 1 },
      { p: [c2[0], Math.max(K[2][1] + 60, r2b - 24)], v: 1 },
      { p: [Math.max(26, rw.x - 96), sweepY] },
      { p: K[3], k: 3, tin: 'h' },
      { p: K[4], k: 4, line: true },
      { p: K[5], k: 5, line: true },
      { p: K[6], k: 6, line: true },
      { p: K[7], k: 7, line: true },
      { p: K[8], k: 8, line: true, tout: 'h' },
      { p: [lane, rwY + 90], v: 1 },
    ];
    // 降落：从右边空白往左拐要等过了最后一个面板的卡片底边（矮窗口里卡片离页脚线很近，
    // 照常拐弯会从最后一张卡片后面穿过去），这时去掉进近点，直接弯到降落点
    const lastGrid = this.panels[this.panels.length - 1].querySelector('.kd-grid');
    const gb = this.box(lastGrid);
    const room = landPt[1] - (gb.y + gb.h + 10);
    // 从竖直往下转成往左的拐弯放大：竖线早点收住，中间加一个斜着的点，飞机慢慢转过来再调头
    if (room >= 90) {
      const turn = Math.min(150, room + 40);
      pts.push(
        { p: [lane, landPt[1] - turn], v: 1 },
        { p: [lane - 70, landPt[1] - 46] },
        { p: [landPt[0] + Math.min(230, (lane - 70 - landPt[0]) * 0.55), landPt[1] - 20] },
      );
    } else pts.push({ p: [lane, landPt[1] - Math.max(34, room)], v: 1 });
    pts.push({ p: landPt, k: 9 });
    this.buildRoute(pts);
    this.wps = [
      { el: this.q('[data-wp="1"]'), l: this.wpL[0] },
      { el: this.q('[data-wp="2"]'), l: this.wpL[1] },
    ];
  }

  buildRoute(pts) {
    const f = (n) => Math.round(n * 10) / 10;
    const P = pts.map((o) => o.p);
    const n = P.length;
    const tan = (i) => {
      const o = pts[i];
      if (o.tin === 'h' || o.tout === 'h') {
        const nb = o.tin === 'h' ? P[i - 1] : P[i + 1];
        return [Math.max(90, Math.hypot(nb[0] - P[i][0], nb[1] - P[i][1]) * 0.9), 0];
      }
      const a = P[Math.max(0, i - 1)],
        b = P[Math.min(n - 1, i + 1)];
      if (o.v) {
        // 竖直航点：切线强制竖直，长竖线不会鼓出去
        const dy = Math.min(Math.abs(P[i][1] - a[1]) || 1e9, Math.abs(b[1] - P[i][1]) || 1e9);
        return [0, Math.min(1.5 * dy, 240)];
      }
      const s = i === 0 || i === n - 1 ? 1 : 0.5;
      return [(b[0] - a[0]) * s, (b[1] - a[1]) * s];
    };
    const pieces = [];
    for (let i = 0; i < n - 1; i++) {
      if (pts[i + 1].line) {
        pieces.push(' L' + f(P[i + 1][0]) + ' ' + f(P[i + 1][1]));
        continue;
      }
      const t1 = tan(i),
        t2 = tan(i + 1);
      pieces.push(
        ' C' +
          f(P[i][0] + t1[0] / 3) +
          ' ' +
          f(P[i][1] + t1[1] / 3) +
          ',' +
          f(P[i + 1][0] - t2[0] / 3) +
          ' ' +
          f(P[i + 1][1] - t2[1] / 3) +
          ',' +
          f(P[i + 1][0]) +
          ' ' +
          f(P[i + 1][1]),
      );
    }
    const route = this.q('[data-route]'),
      flown = this.q('[data-flown]');
    // 每一小段单独量长度，累加出各停靠点、圆点所在的位置
    const cumP = [0];
    for (let i = 0; i < n - 1; i++) {
      route.setAttribute('d', 'M' + f(P[i][0]) + ' ' + f(P[i][1]) + pieces[i]);
      cumP.push(cumP[i] + route.getTotalLength());
    }
    this.cum = [];
    this.wpL = [];
    pts.forEach((o, i) => {
      if (o.k !== undefined) this.cum[o.k] = cumP[i];
      if (o.wp !== undefined) this.wpL[o.wp] = cumP[i];
    });
    const d = 'M' + f(P[0][0]) + ' ' + f(P[0][1]) + pieces.join('');
    route.setAttribute('d', d);
    flown.setAttribute('d', d);
    this.calc = flown;
    this.flown = flown;
    this.L = flown.getTotalLength();
    flown.style.strokeDasharray = this.L + ' ' + (this.L + 10);
    this.pathReady = true;
  }

  lenAt(u) {
    u = this.clamp(u, 0, LAST);
    const i = Math.min(LAST - 1, Math.floor(u));
    return this.cum[i] + (u - i) * (this.cum[i + 1] - this.cum[i]);
  }

  // 长页面：航线随页面排版画出来，纸飞机跟着滚动走
  curve(pts) {
    const f = (n) => Math.round(n * 10) / 10;
    let d = 'M' + f(pts[0][0]) + ' ' + f(pts[0][1]);
    for (let i = 0; i < pts.length - 1; i++) {
      const p0 = pts[i - 1] || pts[i],
        p1 = pts[i],
        p2 = pts[i + 1],
        p3 = pts[i + 2] || p2;
      const lim = Math.hypot(p2[0] - p1[0], p2[1] - p1[1]) * 0.42;
      // 第三项是 'v' 的航点：切线强制竖直，长竖线不会鼓出去
      const t1x = p1[2] === 'v' ? 0 : (p2[0] - p0[0]) / 6,
        t1y = (p2[1] - p0[1]) / 6,
        t2x = p2[2] === 'v' ? 0 : (p3[0] - p1[0]) / 6,
        t2y = (p3[1] - p1[1]) / 6;
      const dy = Math.max(0, p2[1] - p1[1]);
      let k1 = Math.min(1, lim / (Math.hypot(t1x, t1y) || 1)),
        k2 = Math.min(1, lim / (Math.hypot(t2x, t2y) || 1));
      if (t1y > 0) k1 = Math.min(k1, dy / t1y);
      if (t2y > 0) k2 = Math.min(k2, dy / t2y);
      const c1x = p1[0] + t1x * k1,
        c2x = p2[0] - t2x * k2;
      let c1y = p1[1] + t1y * k1,
        c2y = p2[1] - t2y * k2;
      if (c1y > c2y) {
        c1y = c2y = (c1y + c2y) / 2;
      }
      d +=
        ' C' +
        f(c1x) +
        ' ' +
        f(c1y) +
        ',' +
        f(c2x) +
        ' ' +
        f(c2y) +
        ',' +
        f(p2[0]) +
        ' ' +
        f(p2[1]);
    }
    return d;
  }

  layoutFree() {
    const root = this.root;
    const vh = window.innerHeight,
      W = root.clientWidth;
    const rr = root.getBoundingClientRect();
    const rect = (el) => {
      if (!el) return { x: 0, y: 0, w: 0, h: 0 };
      const r = el.getBoundingClientRect();
      return { x: r.left - rr.left, y: r.top - rr.top, w: r.width, h: r.height };
    };
    const mid = (r) => [r.x + r.w / 2, r.y + r.h / 2];
    const title = rect(this.q('[data-title]')),
      head = rect(this.q('[data-head]'));
    const wpEl1 = this.q('[data-wp="1"]'),
      wpEl2 = this.q('[data-wp="2"]');
    const row1 = rect(this.q('[data-row="1"]')),
      row2 = rect(this.q('[data-row="2"]'));
    // 「还有这些」一节的下边：页脚的上边
    const skB = rect(this.footer).y,
      skIn = rect(this.q('[data-skin]'));
    const foot = rect(this.foot),
      plEl = this.plane;
    const wide = !!(wpEl1 && wpEl1.offsetWidth > 0);
    const headB = head.y + head.h;
    // 终点：页脚上边那条线（靠右三分之一处），飞机机腹贴着线
    const landPt = this.landing(foot, plEl ? plEl.offsetWidth : 160);
    const landX = landPt[0];
    const skRight = skIn.x + skIn.w - (W < 720 ? 22 : 40);
    const lane = Math.min(W - 22, Math.max((W + skRight) / 2, skRight + 40));
    let pts;
    if (wide) {
      const c1 = mid(rect(wpEl1)),
        c2 = mid(rect(wpEl2));
      const sx = Math.max(title.x + title.w + 150, W * 0.58),
        sy = title.y + title.h * 0.52;
      const r1b = row1.y + row1.h,
        r2b = row2.y + row2.h;
      pts = [
        [sx, sy],
        [Math.min(W - 160, sx + W * 0.085), sy + (headB - sy) * 0.6],
        [c1[0] + 64, c1[1] - 82],
        c1,
        [c1[0], r1b - 24],
        [(c1[0] + c2[0]) / 2, (r1b + row2.y) / 2],
        c2,
        [c2[0], r2b - 24],
        [c2[0] + 50, r2b + 110],
        [lane, skIn.y + 70, 'v'],
        [lane, skB - 60, 'v'],
        [landX + Math.min(230, (lane - landX) * 0.6), landPt[1] - 24],
        landPt,
      ];
      this.wps = [
        { el: wpEl1, y: c1[1] },
        { el: wpEl2, y: c2[1] },
      ];
    } else {
      const edge = W - (W < 720 ? 12 : 22);
      const sx = Math.min(W - 64, title.x + title.w + 70),
        sy = title.y + title.h * 0.5;
      pts = [
        [sx, sy],
        [edge, headB - 10, 'v'],
        [edge, row1.y + row1.h * 0.5, 'v'],
        [edge, skB - 40, 'v'],
        [landX + (edge - landX) * 0.55, landPt[1] - 18],
        landPt,
      ];
      this.wps = [];
    }
    for (let i = 1; i < pts.length; i++)
      if (pts[i][1] < pts[i - 1][1] + 8) pts[i][1] = pts[i - 1][1] + 8;
    const d = this.curve(pts);
    const route = this.q('[data-route]'),
      flown = this.q('[data-flown]');
    if (!route || !flown) return;
    route.setAttribute('d', d);
    flown.setAttribute('d', d);
    this.calc = flown;
    this.flown = flown;
    this.L = flown.getTotalLength();
    flown.style.strokeDasharray = this.L + ' ' + (this.L + 10);

    const N = 420;
    this.sy = new Float32Array(N + 1);
    let top = -1e9;
    for (let i = 0; i <= N; i++) {
      const p = flown.getPointAtLength((this.L * i) / N);
      top = Math.max(top, p.y);
      this.sy[i] = top;
    }
    this.N = N;
    this.rootH = root.offsetHeight;

    const maxS = Math.max(1, this.rootH - vh);
    const endY = this.sy[N],
      y0 = this.sy[0];
    const k1 = Math.min(vh * 0.34, maxS * 0.2);
    const keys = [
      [0, y0],
      [k1, k1 + vh * 0.45],
    ];
    keys.push([maxS - vh * 0.55, Math.min(endY - 30, maxS - vh * 0.1)]);
    keys.push([maxS, endY]);
    this.keys = keys.filter((k, i) => i === 0 || k[0] > keys[i - 1][0] + 1);
    for (let i = 1; i < this.keys.length; i++)
      if (this.keys[i][1] < this.keys[i - 1][1]) this.keys[i][1] = this.keys[i - 1][1];
    this.pathReady = true;
  }

  targetY(s) {
    const k = this.keys;
    if (s <= k[0][0]) return k[0][1];
    for (let i = 1; i < k.length; i++) {
      if (s <= k[i][0]) {
        const t = (s - k[i - 1][0]) / (k[i][0] - k[i - 1][0]);
        return k[i - 1][1] + (k[i][1] - k[i - 1][1]) * t;
      }
    }
    return k[k.length - 1][1];
  }

  lenAtY(y) {
    const a = this.sy,
      N = this.N;
    if (y <= a[0]) return 0;
    if (y >= a[N]) return this.L;
    let lo = 0,
      hi = N;
    while (hi - lo > 1) {
      const m = (lo + hi) >> 1;
      if (a[m] < y) lo = m;
      else hi = m;
    }
    const t = (y - a[lo]) / Math.max(1e-6, a[hi] - a[lo]);
    return (this.L * (lo + t)) / N;
  }

  /* ---------- 每帧 ---------- */
  onFrame() {
    const root = this.root;
    if (this.mode === 'paged') {
      root.toggleAttribute('data-past-hero', this.p > 0.5);
      if (this.rwBar) {
        const b = this.reduced ? (this.page - MORE) / 5 : (this.u - MORE) / 5;
        this.rwBar.style.transform = 'scaleX(' + this.clamp(b, 0, 1).toFixed(4) + ')';
      }
      return false;
    }
    // 只在版面宽度和上次排版时一样时记：窗口正在变宽变窄、还没重排的那几帧不记，
    // 这样切回翻页时拿到的是变宽之前看到的那一步；刚切到长页面、还在往那一步滚的路上也不记
    if (root.clientWidth === this.W) {
      const at = this.nearestStep();
      if (at === this.freeStep || !(this.freeHold > performance.now())) {
        this.freeHold = 0;
        this.freeStep = at;
      }
    }
    const s = Math.max(0, -root.getBoundingClientRect().top);
    if (s > 320 && s > this.lastS + 4) root.setAttribute('data-navhide', '1');
    else if (s < this.lastS - 4 || s < 320) root.removeAttribute('data-navhide');
    this.lastS = s;
    root.toggleAttribute('data-past-hero', s > 60);

    const fw = this.filterWrap,
      gEl = this.groups;
    if (fw && gEl) {
      const fr = fw.getBoundingClientRect(),
        gr = gEl.getBoundingClientRect();
      const off = fr.top < 15.5 && gr.top < fr.bottom && gr.bottom < window.innerHeight - 40;
      if (off !== !!this.fOff) {
        this.fOff = off;
        fw.toggleAttribute('data-off', off);
      }
    }
    return false;
  }

  placePlane() {
    const plane = this.plane;
    if (!plane || !this.calc) return false;
    const paged = this.mode === 'paged';
    let again = false,
      l,
      u = 0,
      landE = 0,
      moving;
    if (paged) {
      u = this.reduced ? this.page : this.u;
      // 最后一步：先沿跑道线飞到头，停稳后接着飞到页脚线上降落；往回翻时边退边回到跑道线
      const now = performance.now(),
        want = this.page === LAST && !this.anim ? 1 : 0;
      // 降落按距离走：起步加速，快到线上时减速停住
      const D = Math.max(1, this.L - this.cum[LAST]);
      let s = this.clamp(this.landS || 0, 0, D);
      if (this.reduced) s = want ? D : 0;
      else if (want ? s < D : s > 0) {
        const dt = Math.min(64, now - (this.landAt || now));
        if (want) {
          const v = 720 * Math.min(0.25 + s / 180, Math.max(0.05, Math.sqrt((D - s) / 300)));
          s = D - s < 1 ? D : Math.min(D, s + (v * dt) / 1000);
        } else s = Math.max(0, s - (D * dt) / 600);
        this.landAt = now;
        again = true;
      } else this.landAt = 0;
      this.landS = s;
      this.land = s / D;
      landE = this.land;
      l = this.lenAt(u) + s;
      moving = true;
    } else {
      this.land = 0;
      this.landS = 0;
      const s = Math.max(0, -this.root.getBoundingClientRect().top);
      moving = !this.reduced;
      l = moving ? this.lenAtY(this.targetY(s)) : 0;
    }
    const p = this.calc.getPointAtLength(l);
    const a = this.calc.getPointAtLength(Math.max(0, l - 6)),
      b = this.calc.getPointAtLength(Math.min(this.L, l + 6));
    let ang = (Math.atan2(b.y - a.y, b.x - a.x) * 180) / Math.PI;
    // 快落地时把上下浮动收到 0、机头转平：到线上时已经是停稳的姿态，不会落地后再晃一下
    const calm = this.clamp((this.L - l) / 260, 0, 1);
    const amp = (calm * calm * (3 - 2 * calm)).toFixed(3);
    if (amp !== this.amp) {
      this.amp = amp;
      plane.style.setProperty('--amp', amp);
    }
    ang += (((((172 - ang) % 360) + 540) % 360) - 180) * (1 - amp);
    let x = p.x,
      y = p.y,
      sc,
      intro = 1;
    if (paged) {
      // 两栏页 0.7 倍，跑道上缩到 0.5 倍平飞，落地时 0.64 倍
      const sm = (t) => {
        t = this.clamp(t, 0, 1);
        return t * t * (3 - 2 * t);
      };
      sc = u <= 2 ? 0.7 : u < 3 ? 0.7 - 0.2 * sm(u - 2) : 0.5 + 0.14 * landE;
    } else sc = l > this.L - 2 ? 0.64 : 0.7;
    if (this.introOn) {
      intro = this.clamp((performance.now() - this.t0) / 1900, 0, 1);
      if (intro < 1) {
        const e = 1 - Math.pow(1 - intro, 3),
          v = 1 - e;
        // 从窗口左上角外面飞进来（翻页时按舞台现在停的那一屏算）
        const top = paged ? (this.row || 0) * this.ph : 0;
        const P0 = [-260, top - 120],
          C = [p.x - 300, p.y - 150];
        x = v * v * P0[0] + 2 * v * e * C[0] + e * e * p.x;
        y = v * v * P0[1] + 2 * v * e * C[1] + e * e * p.y;
        const dx = 2 * v * (C[0] - P0[0]) + 2 * e * (p.x - C[0]),
          dy = 2 * v * (C[1] - P0[1]) + 2 * e * (p.y - C[1]);
        ang = (Math.atan2(dy, dx) * 180) / Math.PI;
        sc = (paged ? sc : 0.7) + 0.6 * v;
        again = true;
      } else this.introOn = false;
    }
    const c = Math.cos((ang * Math.PI) / 180);
    if (c > 0.18) this.flipT = -1;
    else if (c < -0.18) this.flipT = 1;
    else if (!this.flipT) this.flipT = 1;
    if (this.first === undefined) {
      this.first = 1;
      this.flip = this.flipT;
    }
    this.flip +=
      (this.flipT - this.flip) * this.blend(this.land > 0 && this.land < 1 ? 0.08 : 0.16);
    // 角度按「现在画面上朝哪边」算：翻面时机身压扁到最薄的那一帧才换成另一面的等价角度，
    // 机头方向一直连续，不会先甩一大圈再翻过来（比如从竖直往下转成往左降落的拐弯）
    const fs = this.flip < 0 ? -1 : 1;
    const wrap = (a) => ((((a + 180) % 360) + 360) % 360) - 180;
    if (this.fs && fs !== this.fs) this.rot = wrap(this.rot + (fs > 0 ? -214 : 214));
    let rotT = wrap(fs > 0 ? ang - 197 : ang + 17);
    rotT = fs > 0 ? this.clamp(rotT, -78, 38) : this.clamp(rotT, -38, 78);
    if (this.fs === undefined) this.rot = rotT;
    this.fs = fs;
    this.rot += (rotT - this.rot) * this.blend(0.14);
    if (Math.abs(rotT - this.rot) > 0.2 || Math.abs(this.flipT - this.flip) > 0.01) again = true;
    const w = plane.offsetWidth,
      h = (w * 272) / 418;
    const fx = Math.abs(this.flip) < 0.08 ? (this.flip < 0 ? -0.08 : 0.08) : this.flip;
    plane.style.transform =
      'translate3d(' +
      (x - w / 2).toFixed(1) +
      'px,' +
      (y - h / 2).toFixed(1) +
      'px,0) rotate(' +
      this.rot.toFixed(2) +
      'deg) scale(' +
      (sc * fx).toFixed(3) +
      ',' +
      sc.toFixed(3) +
      ')';
    const drawn = intro < 1 ? 0 : l;
    this.flown.style.strokeDashoffset = (this.L - drawn).toFixed(1);
    const flying = moving && intro >= 1;
    this.wps.forEach((wp) => {
      const lit = flying && (paged ? l >= wp.l - 2 : p.y >= wp.y - 4);
      if (lit !== !!wp.lit) {
        wp.lit = lit;
        wp.el.toggleAttribute('data-lit', lit);
      }
    });
    const landed = flying && l > this.L - 3 && !(paged && this.anim);
    if (landed !== !!this.landed) {
      this.landed = landed;
      plane.toggleAttribute('data-landed', landed);
      this.foot.toggleAttribute('data-landed', landed);
    }
    this.placeShadow(x, y, flying);
    return again;
  }

  // 页脚线上的实线是纸飞机的影子：在飞机正下方，飞得高时又短又淡又虚，越往下越长越实，落地时正好是整段实线
  placeShadow(x, y, on) {
    const sh = this.sh;
    if (!sh) return;
    const H = 300;
    const t = on ? this.clamp(1 - (sh.y - sh.d0 - y) / H, 0, 1) : 0;
    const e = t * t * (3 - 2 * t);
    const s = 0.3 + 0.7 * e,
      tx = x - sh.x0 - sh.rw * 0.42,
      o = sh.rw * 0.42;
    // 只画在页脚线上：超出线两头的部分剪掉（换算到缩放前的坐标）
    const uL = this.clamp(o + (0 - tx - o) / s, 0, sh.rw),
      uR = this.clamp(o + (sh.w - tx - o) / s, 0, sh.rw);
    const key = [tx, s, e, uL, uR].map((v) => v.toFixed(2)).join();
    if (key === this.shKey) return;
    this.shKey = key;
    const st = sh.el.style;
    st.transform = 'translate3d(' + tx.toFixed(1) + 'px,0,0) scaleX(' + s.toFixed(3) + ')';
    st.opacity = (e * e).toFixed(3);
    st.filter = e > 0.97 ? '' : 'blur(' + (2.5 * (1 - e)).toFixed(2) + 'px)';
    st.clipPath = 'inset(-4px ' + (sh.rw - uR).toFixed(1) + 'px -4px ' + uL.toFixed(1) + 'px)';
  }
}

new WorkPage(document.querySelector('.kd'));

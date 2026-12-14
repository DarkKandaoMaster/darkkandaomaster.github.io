// 宽屏「一屏一页」翻页引擎。页面写一个子类继承它，覆写「钩子」一节里的方法接入自己的内容。
// 宽屏（fits 判定）时是 paged 模式：舞台按页整屏翻，滚轮、触控板、键盘、触摸、Tab 焦点、地址里的 #id 都翻页；
// 其余是 free 模式：普通的长页面，元素滚进视口时进场。
// 字段名（u、anim、kick、ease、q……）子类以外的模块也会直接读，别改名。
export class Paged {
  constructor(root) {
    this.root = root;
    this.stage = this.q('[data-stage]');
    this.pages = this.qa('[data-page]');
    this.mode = 'free';
    this.ph = 900;
    this.page = 0;
    // 舞台进度 p 用页数计；u 是子类可用的另一条进度，翻页时和 p 一起缓动到 turnTo() 给的目标（默认等于页号）。
    this.p = 0;
    this.u = 0;
    this.anim = null;
    this.flipEnd = -1e9;
    this.wt = -1e9;
    this.wa = 0;
    this.chain = '';
    this.seen = {};
    this.mx = 0;
    this.my = 0;
    this.tmx = 0;
    this.tmy = 0;
    // 上一帧的时间戳；这一帧相当于几个 120Hz 的帧（缓动按时间换算用）
    this.ft = 0;
    this.fk = 1;
    this.tick = (ts) => this.frame(ts);
    // 进场的元素：到达那一页（free 模式下滚进视口）时加 data-in
    this.rv = '[data-rv], .kd-rise';

    this.reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    root.setAttribute('data-js', '1');
    if (this.reduced) root.setAttribute('data-reduced', '1');
  }

  q(sel) {
    return this.root ? this.root.querySelector(sel) : null;
  }
  qa(sel, el) {
    return Array.prototype.slice.call((el || this.root).querySelectorAll(sel));
  }
  clamp(v, a, b) {
    return Math.min(b, Math.max(a, v));
  }
  ease(t) {
    return 1 - Math.pow(1 - Math.pow(t, 1.18), 3.6);
  }
  // a：120Hz 下每帧走剩余距离的几成；返回这一帧实际该走的几成
  blend(a) {
    return 1 - Math.pow(1 - a, this.fk);
  }

  /* ---------- 钩子（子类覆写） ---------- */
  // 这个窗口用不用翻页模式
  fits(iw, ih) {
    return iw >= 900 && ih >= 520;
  }
  // layout() 写完 data-mode、--ph/--u/--pw、this.W 之后，处理进场之前：子类写自己的尺寸变量、量进场前的位置
  beforeReveal(mode) {}
  // layout() 处理完进场之后，清舞台位移（free）、更新 .kd-vs 之前：子类量自己的版面
  afterReveal(mode) {}
  // go() 里 page / data-page 已改好、路过的页已进场，开始动画（或直接到位）之前调用；
  // instant：直接到位。返回 u 的目标值
  turnTo(n, from, instant) {
    return n;
  }
  // 翻页动画结束（或直接到位）时
  arrive(n) {}
  // 按进度 p 摆舞台
  placeStage(p) {
    if (this.stage)
      this.stage.style.transform = 'translate3d(0,' + (-p * this.ph).toFixed(2) + 'px,0)';
  }
  // 每帧在推进翻页动画、摆好舞台之后调用（两种模式都调）；返回 true 表示还要下一帧
  onFrame() {
    return false;
  }
  // this.pathReady 为真时每帧最后调用；返回 true 表示还要下一帧
  placePlane() {
    return false;
  }
  // 滚轮、键盘、触摸要翻页之前，先给当前页自己消化（比如页内横移）。wheelIn / keyIn 返回 true 表示这次输入已用掉
  wheelIn(dx, dy, push) {
    return false;
  }
  // 这一下滚轮按哪个轴的位移算（惯性过滤和翻页方向都用它）；默认竖轴
  wheelAxis(dx, dy) {
    return dy;
  }
  keyIn(dir) {
    return false;
  }
  // 触摸滑动的每一步；用掉了就把 this.tUsedH 设成 true，松手时不再翻页
  touchIn(ddx, ddy) {}
  // 拿到焦点的元素属于哪一页（返回那一页的元素，不属于任何页返回 null）
  pageOf(el) {
    return el && el.closest ? el.closest('[data-page]') : null;
  }
  // 焦点带着翻到第 i 页之后（i 为 -1 表示不属于任何页）
  focused(el, i) {}
  // free 模式：这个进场元素要不要单独盯着（不盯的由别的元素进场时一起带出来）
  watches(el) {
    return true;
  }
  // free 模式：盯着的元素滚进视口
  entered(el) {
    el.setAttribute('data-in', '1');
  }
  // paged 模式下这个元素被浏览器滚动了要不要拉回 0
  noScroll(t) {
    return t.hasAttribute('data-page');
  }
  // free 模式下现在看到的是哪一页（改窗口切到 paged 时翻到它）
  pageAt() {
    return [...this.pages].reverse().find((page) => page.getBoundingClientRect().top <= 1);
  }
  // 哪些元素要跟着鼠标（读 --mx、--my）：只写到它们身上，不写根元素——写根元素整棵树每帧都要重算样式
  pointerEls() {
    return this.qa('.kd-pat');
  }
  // 正在放动画、这时候重排会卡一下（图片陆续到达会触发重排）；子类可以加上自己的动画
  busy() {
    return this.mode === 'paged' && !!this.anim;
  }

  /* ---------- 进场 ---------- */
  // quick：快速连翻时一闪而过的页，加 data-quick，CSS 里可以让它直接出现
  reveal(i, quick = false) {
    const pg = this.pages && this.pages[i];
    if (!pg || this.seen[i]) return;
    this.seen[i] = 1;
    if (quick) pg.setAttribute('data-quick', '1');
    this.qa(this.rv, pg).forEach((el) => el.setAttribute('data-in', '1'));
  }

  revealAll() {
    this.qa(this.rv).forEach((el) => el.setAttribute('data-in', '1'));
  }

  setupObserver() {
    if (this.io) return;
    if (!window.IntersectionObserver) {
      this.revealAll();
      return;
    }
    this.io = new IntersectionObserver(
      (entries) => {
        entries.forEach((en) => {
          if (en.isIntersecting) {
            this.entered(en.target);
            this.io.unobserve(en.target);
          }
        });
      },
      { threshold: 0.2 },
    );
    this.qa(this.rv).forEach((el) => {
      if (el.hasAttribute('data-in')) return;
      if (!this.watches(el)) return;
      this.io.observe(el);
    });
  }

  /* ---------- 版面 ---------- */
  scheduleLayout() {
    clearTimeout(this.layoutTimer);
    this.layoutTimer = setTimeout(() => {
      // 动画途中先不排，过 90ms 再看
      if (this.busy()) return this.scheduleLayout();
      this.layout();
      this.kick();
    }, 90);
  }

  layout() {
    const root = this.root;
    if (!root || !this.stage) return;
    const ih = window.innerHeight,
      iw = window.innerWidth;
    const mode = this.fits(iw, ih) ? 'paged' : 'free';
    const prevMode = this.mode;
    this.mode = mode;
    root.setAttribute('data-mode', mode);
    const ph = ih;
    this.ph = ph;
    root.style.setProperty('--ph', ph + 'px');
    root.style.setProperty('--u', (mode === 'paged' ? ih / 100 : 8).toFixed(3) + 'px');
    const W = root.clientWidth;
    this.W = W;
    root.style.setProperty('--pw', W + 'px');

    this.beforeReveal(mode);
    if (this.reduced) this.revealAll();
    else if (mode === 'free') this.setupObserver();
    else if (prevMode !== 'paged') {
      this.io?.disconnect();
      this.io = null;
      this.reveal(this.page);
    }

    this.afterReveal(mode);
    if (mode !== 'paged' && this.stage) this.stage.style.transform = '';
    if (mode !== 'paged') root.scrollTop = 0;

    this.qa('.kd-vs').forEach((el) => this.updVs(el));
  }

  /* ---------- 翻页 ---------- */
  go(n, instant = false) {
    if (this.mode !== 'paged') return;
    n = this.clamp(Math.round(n), 0, this.pages.length - 1);
    if (n === this.page && !this.anim && !instant) return;
    const from = this.page;
    const uFrom = this.u;
    this.page = n;
    this.root.setAttribute('data-page', String(n));
    clearTimeout(this.revealTimer);
    for (let k = Math.min(from, n) + 1; k < Math.max(from, n); k++) this.reveal(k, true);
    const uTo = this.turnTo(n, from, instant);
    if (this.reduced || instant) {
      this.anim = null;
      this.p = n;
      this.u = uTo;
      this.flipEnd = performance.now();
      this.reveal(n);
      this.arrive(n);
      if (instant) {
        cancelAnimationFrame(this.raf);
        this.frame();
      } else this.kick();
      return;
    }
    const dur = 900;
    this.anim = { from: this.p, to: n, uFrom: uFrom, uTo: uTo, t0: performance.now(), dur: dur };
    this.revealTimer = setTimeout(() => this.reveal(n), 250);
    this.kick();
  }

  /* ---------- 输入 ---------- */
  bindEvents() {
    const root = this.root;
    if (!this.reduced) {
      window.addEventListener(
        'pointermove',
        (e) => {
          this.tmx = (e.clientX / innerWidth) * 2 - 1;
          this.tmy = (e.clientY / Math.min(innerHeight, 1200)) * 2 - 1;
          this.kick();
        },
        { passive: true },
      );
    }
    root.addEventListener('wheel', (e) => this.wheel(e), { passive: false });
    root.addEventListener('touchstart', (e) => this.touchStart(e), { passive: true });
    root.addEventListener('touchmove', (e) => this.touchMove(e), { passive: false });
    root.addEventListener('touchend', () => this.touchEnd(), { passive: true });
    root.addEventListener('touchcancel', () => {
      this.tx0 = undefined;
    });
    root.addEventListener('focusin', (e) => this.focusIn(e));
    root.addEventListener('scroll', (e) => this.rootScroll(e), true);
    root.addEventListener('load', () => this.scheduleLayout(), true);
    document.addEventListener('scroll', () => this.kick(), { capture: true, passive: true });
    window.addEventListener('keydown', (e) => this.key(e));
    window.addEventListener('hashchange', () => this.openHash());
    window.addEventListener('resize', () => {
      cancelAnimationFrame(this.rzRaf);
      this.rzRaf = requestAnimationFrame(() => {
        const previousMode = this.mode;
        const current = this.mode === 'paged' ? this.pages[this.page] : this.pageAt();
        this.layout();
        if (previousMode !== this.mode && current) {
          if (this.mode === 'paged') {
            window.scrollTo(0, 0);
            this.go(this.pages.indexOf(current), true);
          } else {
            current.scrollIntoView();
          }
        }
        this.kick();
      });
    });
    new ResizeObserver(() => this.scheduleLayout()).observe(root);
  }

  openHash() {
    const page = this.pages.find((section) => section.id && '#' + section.id === location.hash);
    if (!page) return;
    if (this.mode === 'paged') this.go(this.pages.indexOf(page), true);
    else {
      page.scrollIntoView();
      this.kick();
    }
  }

  vsCan(el, dy) {
    const max = el.scrollHeight - el.clientHeight;
    if (max <= 1) return false;
    const cur = el === this.vsEl ? this.vsTarget : el.scrollTop;
    return dy > 0 ? cur < max - 1 : cur > 1;
  }

  wheel(e) {
    if (e.ctrlKey || this.mode !== 'paged') return;
    e.preventDefault();
    const now = performance.now();
    let dy = e.deltaY,
      dx = e.deltaX;
    if (e.deltaMode === 1) {
      dy *= 36;
      dx *= 36;
    } else if (e.deltaMode === 2) {
      dy *= this.ph;
      dx *= this.ph;
    }
    const d = this.wheelAxis(dx, dy);
    const gap = now - this.wt,
      prevA = this.wa;
    this.wt = now;
    this.wa = Math.abs(d);
    // 一串连续的滚轮里：先连着三次没变大（惯性在衰减，或鼠标匀速一格格滚），之后突然明显变大，才算用户重新发了一次力
    if (gap >= 300) this.dec = 0;
    const push = gap >= 300 || ((this.dec || 0) >= 3 && this.wa > prevA + 2 && this.wa >= 6);
    if (this.wa <= prevA) this.dec = (this.dec || 0) + 1;
    else if (push) this.dec = 0;
    if (this.anim) return;
    const since = now - this.flipEnd;
    const fresh =
      since < 1600 ? gap >= 120 || Math.abs(d) > prevA + 2 : Math.abs(dy) + Math.abs(dx) >= 4;
    // 翻页刚结束时，触控板惯性的尾巴（间隔短、越来越小）一律吞掉
    if (this.postFlip) {
      if (since < 1600 && !fresh) return;
      this.postFlip = false;
    }
    const vs = e.target && e.target.closest ? e.target.closest('[data-vscroll]') : null;
    if (vs && dy !== 0 && Math.abs(dy) >= Math.abs(dx)) {
      if (this.vsCan(vs, dy)) {
        if (this.vsEl !== vs) {
          this.vsEl = vs;
          this.vsTarget = vs.scrollTop;
        }
        this.vsTarget = this.clamp(this.vsTarget + dy, 0, vs.scrollHeight - vs.clientHeight);
        this.chain = 'v';
        this.kick();
        return;
      }
      if (this.chain === 'v' && !push) return;
    }
    if (this.wheelIn(dx, dy, push)) return;
    if (d === 0) return;
    if (this.chain && !push) return;
    this.chain = '';
    if (!fresh) return;
    this.go(this.page + (d > 0 ? 1 : -1));
  }

  key(e) {
    if (this.mode !== 'paged') return;
    const t = e.target;
    if (e.defaultPrevented || e.altKey || e.ctrlKey || e.metaKey || e.shiftKey) return;
    if (t instanceof Element && t.closest('textarea, input, select, [contenteditable]')) return;
    const k = e.key;
    if (t instanceof Element && t.closest('a, button') && (k === ' ' || k === 'Spacebar')) return;
    let dir = 0;
    if (k === 'PageDown' || k === 'ArrowDown' || k === ' ' || k === 'Spacebar') dir = 1;
    else if (k === 'PageUp' || k === 'ArrowUp') dir = -1;
    else if (k === 'Home') {
      e.preventDefault();
      this.go(0);
      return;
    } else if (k === 'End') {
      e.preventDefault();
      this.go(this.pages.length - 1);
      return;
    }
    if (!dir) return;
    if (t instanceof Element && t.matches('.kd-vs[tabindex]') && this.vsCan(t, dir)) return;
    e.preventDefault();
    if (this.anim) return;
    if (this.keyIn(dir)) return;
    this.go(this.page + dir);
  }

  touchStart(e) {
    if (this.mode !== 'paged' || !e.touches[0]) return;
    const t = e.touches[0];
    this.tx0 = this.tx = t.clientX;
    this.ty0 = this.ty = t.clientY;
    this.tUsedH = false;
    this.tVs = e.target && e.target.closest ? e.target.closest('[data-vscroll]') : null;
  }

  touchMove(e) {
    if (this.mode !== 'paged' || !e.touches[0]) return;
    const t = e.touches[0];
    const ddx = this.tx - t.clientX,
      ddy = this.ty - t.clientY;
    this.tx = t.clientX;
    this.ty = t.clientY;
    if (this.tVs && Math.abs(ddy) >= Math.abs(ddx) && this.vsCan(this.tVs, ddy)) return;
    e.preventDefault();
    this.touchIn(ddx, ddy);
  }

  touchEnd() {
    if (this.mode !== 'paged' || this.tx0 === undefined) return;
    const dy = this.ty0 - this.ty,
      dx = this.tx0 - this.tx;
    const vsMoved =
      this.tVs && this.tVs.scrollHeight > this.tVs.clientHeight + 1 && this.vsCan(this.tVs, dy);
    if (!this.anim && !this.tUsedH && !vsMoved && Math.abs(dy) > 48 && Math.abs(dy) > Math.abs(dx))
      this.go(this.page + (dy > 0 ? 1 : -1));
    this.tx0 = undefined;
  }

  focusIn(e) {
    if (this.mode !== 'paged') return;
    const pg = this.pageOf(e.target);
    const i = pg ? this.pages.indexOf(pg) : -1;
    this.root.scrollTop = 0;
    this.root.scrollLeft = 0;
    if (pg) {
      pg.scrollTop = 0;
      pg.scrollLeft = 0;
    }
    if (i >= 0 && (i !== this.page || this.anim)) this.go(i, true);
    this.focused(e.target, i);
  }

  rootScroll(e) {
    const t = e.target;
    if (t === this.root) {
      if (this.mode === 'paged' && (this.root.scrollTop || this.root.scrollLeft)) {
        this.root.scrollTop = 0;
        this.root.scrollLeft = 0;
      }
      return;
    }
    if (t && t.classList && t.classList.contains('kd-vs')) this.updVs(t);
    else if (this.mode === 'paged' && t && t.hasAttribute && this.noScroll(t)) {
      t.scrollTop = 0;
      t.scrollLeft = 0;
    } else if (this.mode === 'free') this.kick();
  }

  // 页内的竖向滚动区（.kd-vs，滚轮/触摸要先滚它的加 data-vscroll）：标出有没有溢出、到没到顶/底
  updVs(el) {
    const max = el.scrollHeight - el.clientHeight;
    el.toggleAttribute('data-ov', max > 2);
    if (max > 2 && el.getAttribute('role') === 'region') el.tabIndex = 0;
    else el.removeAttribute('tabindex');
    el.toggleAttribute('data-top', el.scrollTop > 2);
    el.toggleAttribute('data-end', el.scrollTop >= max - 2);
  }

  /* ---------- 每帧 ---------- */
  kick() {
    if (!this.raf) this.raf = requestAnimationFrame(this.tick);
  }

  frame(ts) {
    this.raf = 0;
    const root = this.root;
    if (!root) return;
    const now = performance.now();
    // 「每帧走剩余距离的几成」这类缓动按时间换算：以 120Hz 的一帧为准，60Hz、240Hz 的屏上快慢一样
    const ft = ts === undefined ? now : ts;
    const gap = ft - this.ft;
    // 停过再启动（隔了 100ms 以上）按一帧算；中途卡了一下最多按 34ms 算，免得一步跳到头
    this.fk = this.ft && gap > 0 && gap < 100 ? Math.min(gap, 34) / (1000 / 120) : 1;
    this.ft = ft;
    let again = false;

    const km = this.blend(0.08);
    this.mx += (this.tmx - this.mx) * km;
    this.my += (this.tmy - this.my) * km;
    if (Math.abs(this.tmx - this.mx) + Math.abs(this.tmy - this.my) > 0.002) again = true;
    if (!this.reduced) {
      const mx = this.mx.toFixed(4),
        my = this.my.toFixed(4);
      if (mx !== this.mxS || my !== this.myS) {
        this.mxS = mx;
        this.myS = my;
        if (!this.ptr) this.ptr = this.pointerEls();
        this.ptr.forEach((el) => {
          el.style.setProperty('--mx', mx);
          el.style.setProperty('--my', my);
        });
      }
    }

    if (this.vsEl) {
      const el = this.vsEl,
        cur = el.scrollTop,
        d = this.vsTarget - cur;
      if (Math.abs(d) < 1) {
        el.scrollTop = this.vsTarget;
        this.vsEl = null;
      } else {
        let s = d * this.blend(0.24);
        if (Math.abs(s) < 1) s = d > 0 ? 1 : -1;
        el.scrollTop = cur + s;
        again = true;
      }
      this.updVs(el);
    }

    if (this.mode === 'paged') {
      if (this.anim) {
        const a = this.anim,
          t = this.clamp((now - a.t0) / a.dur, 0, 1),
          e = this.ease(t);
        this.p = a.from + (a.to - a.from) * e;
        this.u = a.uFrom + (a.uTo - a.uFrom) * e;
        if (t >= 1) {
          this.p = a.to;
          this.u = a.uTo;
          this.anim = null;
          this.flipEnd = now;
          this.postFlip = true;
          this.arrive(a.to);
        } else again = true;
      }
      this.placeStage(this.p);
    }
    if (this.onFrame()) again = true;

    if (this.pathReady) {
      if (this.placePlane()) again = true;
    }
    if (again) this.kick();
  }
}

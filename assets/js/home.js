class Home {
  constructor(root) {
    this.root = root;
    this.stage = this.q('[data-stage]');
    this.pages = this.qa('[data-page]');
    this.mode = 'free';
    this.ph = 900;
    this.page = 0;
    // 舞台进度 p 用页数计，航线进度 u 额外包含经历页的横移段。
    this.p = 0;
    this.u = 0;
    this.h = 0;
    this.hx = 0;
    this.hTarget = 0;
    this.travel = 0;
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
    this.rot = -3;
    this.flip = 1;
    this.tick = () => this.frame();

    this.quotes = [
      'DarkKandaoMaster是最强的！！',
      '我将踏上一段愉快的旅程，与你一同的旅程，无论何时，都与你一起',
      '世界是一个巨大的宝石箱，装满了熠熠生辉的宝石',
    ];
    this.quoteIndex = 0;
    this.quoteText = this.q('[data-quote-text]');
    this.patLines = [
      '欢迎来玩～',
      '作品在右上角。',
      '房间里有一扇门，点开看看。',
      'DarkKandaoMaster是最强的！！',
    ];
    this.pats = 0;
    this.noteCount = 0;
    this.sending = false;
    this.draft = this.q('[data-ask] textarea');
    this.tossButton = this.q('[data-tossbtn]');
    this.count = this.q('.kd-count');

    this.reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    root.setAttribute('data-js', '1');
    if (this.reduced) {
      root.setAttribute('data-reduced', '1');
      this.qa('.kd-mq').forEach((row) => {
        row.tabIndex = 0;
      });
    }
    this.buildHeatmap();
    this.updateDraft();

    const hero = this.q('[data-hero]');
    const img = this.q('[data-hero-img]');
    const showHero = () => hero.setAttribute('data-loaded', '1');
    if (this.reduced || (img.complete && img.naturalWidth)) requestAnimationFrame(showHero);
    else {
      img.addEventListener('load', showHero, { once: true });
      img.addEventListener('error', showHero, { once: true });
      setTimeout(showHero, 2200);
    }

    // 开场模块是现取的：等它到了再处理地址里的 #hello，直接打开也能看到开场
    const intro = this.loadIntro();
    this.layout();
    if (intro) intro.then(() => this.openHash());
    else this.openHash();
    this.bindEvents();
    this.loadWall();
    this.startQuoteTimer();
    this.kick();
  }

  bindEvents() {
    const root = this.root;
    const nav = this.q('.kd-nav');
    const current = this.q('.kd-nav a[aria-current="page"]');
    const resetBubble = () => this.bubbleTo(current);
    this.qa('a', nav).forEach((el) => {
      el.addEventListener('mouseenter', () => this.bubbleTo(el));
      el.addEventListener('focus', () => this.bubbleTo(el));
    });
    nav.addEventListener('mouseleave', resetBubble);
    nav.addEventListener('focusout', (e) => {
      if (!nav.contains(e.relatedTarget)) resetBubble();
    });
    resetBubble();

    const desk = this.q('[data-desk]');
    if (!this.reduced) {
      desk.addEventListener('mousemove', (e) => {
        const r = desk.getBoundingClientRect();
        desk.style.setProperty('--px', (((e.clientX - r.left) / r.width) * 2 - 1).toFixed(3));
        desk.style.setProperty('--py', (((e.clientY - r.top) / r.height) * 2 - 1).toFixed(3));
      });
      desk.addEventListener('mouseleave', () => {
        desk.style.setProperty('--px', '0');
        desk.style.setProperty('--py', '0');
      });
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
    this.q('.kd-cue').addEventListener('click', (e) => {
      e.preventDefault();
      if (this.mode === 'paged') this.go(1);
      else this.pages[1].scrollIntoView({ behavior: this.reduced ? 'auto' : 'smooth' });
    });
    this.q('[data-quote]').addEventListener('click', () => {
      this.changeQuote();
      this.startQuoteTimer();
    });
    this.q('[data-copy="mail"]').addEventListener('click', (e) =>
      this.copy(e.currentTarget, '2837619550@qq.com', '复制邮箱'),
    );
    this.q('[data-copy="qq"]').addEventListener('click', (e) =>
      this.copy(e.currentTarget, '1026364290', '复制群号'),
    );
    const pat = this.q('.kd-pat');
    pat.addEventListener('click', () => this.pat(pat));
    this.draft.addEventListener('input', () => this.updateDraft());
    this.tossButton.addEventListener('click', () => this.tossNote());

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
        const current =
          this.mode === 'paged'
            ? this.pages[this.page]
            : [...this.pages].reverse().find((page) => page.getBoundingClientRect().top <= 1);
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

  async copy(button, text, rest) {
    const status = button.querySelector('[role="status"]');
    try {
      await navigator.clipboard.writeText(text);
      status.textContent = '已复制';
    } catch {
      status.textContent = '没复制上，手动选一下';
    }
    clearTimeout(button.copyTimer);
    button.copyTimer = setTimeout(() => {
      status.textContent = rest;
    }, 1900);
  }

  changeQuote() {
    this.quoteIndex = (this.quoteIndex + 1) % this.quotes.length;
    const target = this.quotes[this.quoteIndex];
    const quote = this.quoteText.parentElement;
    quote.dataset.flip = quote.dataset.flip === 'a' ? 'b' : 'a';
    quote.dataset.len = this.lenTier(target);
    clearInterval(this.scramble);
    if (this.reduced) {
      this.quoteText.textContent = target;
      return;
    }
    const glyphs = '＃＊＋＝％＆§†‡∞ΩΣ×÷';
    const n = Math.max(this.quoteText.textContent.length, target.length);
    const steps = 15;
    let t = 0;
    this.scramble = setInterval(() => {
      t += 1;
      const k = Math.floor((target.length * t) / steps);
      let s = target.slice(0, k);
      for (let i = k; i < Math.min(n, k + 5, target.length + 1); i++)
        s += glyphs[Math.floor(Math.random() * glyphs.length)];
      if (t >= steps) {
        clearInterval(this.scramble);
        s = target;
      }
      this.quoteText.textContent = s;
    }, 44);
  }

  startQuoteTimer() {
    clearInterval(this.quoteTimer);
    this.quoteTimer = setInterval(() => this.changeQuote(), 6000);
  }

  pat(button) {
    const bubble = this.q('.kd-bubble');
    bubble.textContent = this.patLines[this.pats % this.patLines.length];
    this.pats += 1;
    bubble.hidden = false;
    button.dataset.k = button.dataset.k === 'a' ? 'b' : 'a';
    clearTimeout(this.bubbleTimer);
    this.bubbleTimer = setTimeout(() => {
      bubble.hidden = true;
    }, 2800);
  }

  updateDraft() {
    this.count.textContent = this.draft.value.length + ' / 200';
    this.draft.dataset.sending = String(this.sending);
    this.tossButton.disabled = !this.draft.value.trim() || this.sending;
  }

  buildHeatmap() {
    const heat = this.q('.kd-heat');
    const months = this.q('[data-heat-months]');
    const weeks = this.q('[data-heat-weeks]');
    const tip = this.q('[data-heat-tip]');
    const levels =
      '0'.repeat(175) +
      '0000002' +
      '2232222' +
      '2221133' +
      '2211211' +
      '2111110' +
      '1101000' +
      '0000010' +
      '0000012' +
      '1221011' +
      '0111112' +
      '2112110' +
      '0000111' +
      '1212310' +
      '2233333' +
      '3333331' +
      '3323302' +
      '3223200' +
      '2232111' +
      '2133223' +
      '3321322' +
      '2244444' +
      '3233344' +
      '4444444' +
      '4444443' +
      '4333444' +
      '4444434' +
      '4434444' +
      '4344433';
    const weekdays = ['周一', '周二', '周三', '周四', '周五', '周六', '周日'];
    const names = ['没有记录', '少', '偏少', '偏多', '多'];
    const mix = [0, 26, 52, 78, 100];
    for (const [week, name] of [
      [1, '11月'],
      [5, '12月'],
      [10, '1月'],
      [14, '2月'],
      [18, '3月'],
      [23, '4月'],
      [27, '5月'],
      [31, '6月'],
      [36, '7月'],
      [40, '8月'],
      [45, '9月'],
      [49, '10月'],
    ]) {
      const label = document.createElement('span');
      label.style.cssText = 'position:absolute;top:0;white-space:nowrap;left:' + week * 17 + 'px';
      label.textContent = name;
      months.append(label);
    }
    for (let c = 0; c < 53; c++) {
      const week = document.createElement('div');
      week.style.cssText = 'display:flex;flex-direction:column;gap:3px';
      for (let r = 0; r < 7; r++) {
        const level = Number(levels[c * 7 + r]);
        const date = new Date(Date.UTC(2025, 9, 27 + c * 7 + r)).toISOString().slice(0, 10);
        const cell = document.createElement('i');
        cell.className = 'kd-cell';
        cell.style.setProperty('--lv', mix[level] + '%');
        cell.style.setProperty('--d', c * 13 + r * 24 + 'ms');
        cell.addEventListener('mouseenter', () => {
          tip.textContent = date + ' ' + weekdays[r] + ' · 用量：' + names[level];
        });
        week.append(cell);
      }
      weeks.append(week);
    }
    heat.hidden = false;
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

  lenTier(s) {
    let w = 0;
    for (let i = 0; i < s.length; i++) w += s.charCodeAt(i) < 256 ? 0.55 : 1;
    return w > 19 ? 'l' : 's';
  }

  bubbleTo(el) {
    const b = this.q('[data-nav-bubble]');
    if (!b || !el) return;
    b.style.width = el.offsetWidth + 'px';
    b.style.transform = 'translate3d(' + el.offsetLeft + 'px,0,0)';
    b.style.opacity = '1';
  }

  /* ---------- 进场 ---------- */
  // quick：快速连翻时一闪而过的页，「你好」页的头像不再从正中移过去，直接在原位出现
  reveal(i, quick = false) {
    const pg = this.pages && this.pages[i];
    if (!pg || this.seen[i]) return;
    this.seen[i] = 1;
    if (quick) pg.setAttribute('data-quick', '1');
    this.qa('[data-rv], .kd-rise, .kd-rvg', pg).forEach((el) => el.setAttribute('data-in', '1'));
  }

  revealAll() {
    this.qa('[data-rv], .kd-rise, .kd-rvg').forEach((el) => el.setAttribute('data-in', '1'));
  }

  /* ---------- 开场 ---------- */
  // 每次打开页面后第一次看到「你好」页，头像弹出之前先播一段开场。
  // 用的是 assets/js/intro/index.js（它再调 cutin.js 和 loop.js）。
  loadIntro() {
    if (this.reduced) return null;
    return import('./intro/index.js').then(
      (m) => {
        this.introFn = m.default;
      },
      () => {},
    );
  }

  // flip：开场是和 900ms 翻页一起开始（true），还是页面已经在眼前（false：直接打开 #hello、窄屏滚到）。
  // 开场模块收到 ctx，自己往 ctx.layer / ctx.back 里放东西、播动画，返回 { pop, end, cancel }：
  // pop 是多少毫秒后头像开始弹出，end 是多少毫秒后可以把两层拿掉，cancel 在没播完就翻走时调用。
  startIntro(flip) {
    const pg = this.pages[1],
      ava = this.q('[data-ava]');
    if (!this.introFn || this.reduced || this.intro || !pg || this.seen[1] || !ava) return;
    // 两层：layer 盖在内容上面，back 垫在内容和纸飞机下面
    const mk = (cls) => {
      const el = document.createElement('div');
      el.className = cls;
      el.setAttribute('aria-hidden', 'true');
      return pg.appendChild(el);
    };
    const layer = mk('kd-intro'),
      back = mk('kd-intro kd-intro-back');
    // 头像起始位置的中心（相对本页左上角）：宽屏在内容区正中，窄屏在方框正中
    const a = ava.getBoundingClientRect(),
      b = pg.getBoundingClientRect();
    const ctx = {
      home: this,
      pg: pg,
      layer: layer,
      back: back,
      ava: ava,
      flip: flip,
      mode: this.mode,
      cx: a.left + a.width / 2 - b.left,
      cy: a.top + a.height / 2 - b.top,
      size: ava.offsetWidth,
      W: b.width,
      H: b.height,
    };
    let r;
    try {
      r = this.introFn(ctx) || {};
    } catch {
      r = {};
    }
    // 播了开场，右边那句话一律从「DarkKandaoMaster是最强的！！」开始，6 秒后再照常轮换
    const q0 = this.quotes[0];
    this.quoteIndex = 0;
    clearInterval(this.scramble);
    this.quoteText.textContent = q0;
    this.quoteText.parentElement.dataset.len = this.lenTier(q0);
    this.startQuoteTimer();
    const pop = Math.max(0, r.pop || 0);
    // 现有进场从 reveal 起算：翻页时 250ms 后才 reveal，头像本身还有一小段延迟
    const h0 = Math.max(0, pop - (flip ? 250 : 0) - (this.mode === 'paged' ? 150 : 50));
    pg.style.setProperty('--h0', h0 + 'ms');
    this.intro = {
      layers: [layer, back],
      cancel: r.cancel,
      timer: setTimeout(() => this.endIntro(), Math.max(pop, r.end || 0) + 50),
    };
  }

  // gone：开场没播完人就翻走了
  endIntro(gone = false) {
    const it = this.intro;
    if (!it) return;
    this.intro = null;
    clearTimeout(it.timer);
    if (gone && it.cancel) it.cancel();
    it.layers.forEach((el) => el.remove());
    if (gone && !this.seen[1]) this.pages[1].style.removeProperty('--h0');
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
            if (en.target.hasAttribute('data-desk')) this.startIntro(false);
            en.target.setAttribute('data-in', '1');
            // 「你好」的方框：头像、卡片跟方框一起进场，先后靠 CSS 里的延迟排
            if (en.target.hasAttribute('data-desk'))
              this.qa('[data-rv]', en.target).forEach((el) => el.setAttribute('data-in', '1'));
            this.io.unobserve(en.target);
          }
        });
      },
      { threshold: 0.2 },
    );
    this.qa('[data-rv], .kd-rise, .kd-rvg').forEach((el) => {
      if (el.hasAttribute('data-in')) return;
      if (el.parentElement.closest('[data-desk]')) return;
      this.io.observe(el);
    });
  }

  scheduleLayout() {
    clearTimeout(this.layoutTimer);
    this.layoutTimer = setTimeout(() => {
      this.layout();
      this.kick();
    }, 90);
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

  layout() {
    const root = this.root;
    if (!root || !this.stage) return;
    const ih = window.innerHeight,
      iw = window.innerWidth;
    const mode = iw >= 900 && ih >= 520 ? 'paged' : 'free';
    const prevMode = this.mode,
      prevTravel = this.travel;
    this.mode = mode;
    root.setAttribute('data-mode', mode);
    const ph = ih;
    this.ph = ph;
    root.style.setProperty('--ph', ph + 'px');
    root.style.setProperty('--u', (mode === 'paged' ? ih / 100 : 8).toFixed(3) + 'px');
    const W = root.clientWidth;
    this.W = W;
    root.style.setProperty('--pw', W + 'px');
    const cl = Math.max(mode === 'free' && W <= 720 ? 20 : 40, (W - 1160) / 2 + 40);
    this.cl = cl;
    const S = this.clamp((mode === 'paged' ? ih / 100 : 8) * 48, 276, 440);
    root.style.setProperty(
      '--cs',
      (mode === 'free' && W <= 560 ? 0.74 : this.clamp(S / 440, 0.8, 1)).toFixed(3),
    );
    const ms = W < 1360 ? this.clamp(cl + 16, 64, 96) : this.clamp(cl + 16, 96, 136);
    root.style.setProperty('--ms', (mode === 'free' ? 76 : ms) + 'px');

    this.placeAvatar(mode);
    if (this.reduced) this.revealAll();
    else if (mode === 'free') this.setupObserver();
    else if (prevMode !== 'paged') {
      this.io?.disconnect();
      this.io = null;
      this.reveal(this.page);
    }

    this.showNav(mode === 'paged' ? this.p > 0.5 : -root.getBoundingClientRect().top > ph * 0.5);

    // 横向轨道
    const track = this.q('[data-track]');
    const cards = track ? this.qa('.kd-card', track) : [];
    if (cards.length && mode !== 'free') {
      const last = cards[cards.length - 1];
      this.travel = Math.max(0, last.offsetLeft + last.offsetWidth - (W - cl));
    } else this.travel = 0;
    if (mode === 'paged') {
      const ratio = prevTravel > 0 ? this.hx / prevTravel : this.page > 2 ? 1 : 0;
      const targetRatio = prevTravel > 0 ? this.hTarget / prevTravel : ratio;
      this.hx = ratio * this.travel;
      this.hTarget = targetRatio * this.travel;
      this.h = this.travel ? this.hx / this.travel : this.page > 2 ? 1 : 0;
    } else {
      this.hx = this.hTarget = 0;
      this.h = 0;
    }
    if (track)
      track.style.transform =
        mode === 'paged' ? 'translate3d(' + (-this.hx).toFixed(1) + 'px,0,0)' : '';
    if (mode !== 'paged' && this.stage) this.stage.style.transform = '';
    if (mode !== 'paged') root.scrollTop = 0;

    this.qa('.kd-vs').forEach((el) => this.updVs(el));

    if (mode === 'free') {
      this.pathReady = false;
      return;
    }
    this.buildRoute(W, ph, cl);
  }

  // 「你好」页进场时头像先停在内容区正中：量出它离正中的水平距离，写进 --avx。
  // 只在进场前用得上；自由滚动（上下排）和减少动效时不移动。
  placeAvatar(mode) {
    const ava = this.q('[data-ava]');
    if (!ava || ava.hasAttribute('data-in')) return;
    let dx = 0;
    if (mode === 'paged' && !this.reduced) {
      // 头像在方框正中，量方框（自身没有位移）比量头像准，还能取到小数像素
      const hello = ava.closest('.kd-hello');
      const cs = getComputedStyle(hello);
      const hb = hello.getBoundingClientRect(),
        db = this.q('[data-desk]').getBoundingClientRect();
      const pl = parseFloat(cs.paddingLeft) || 0,
        pr = parseFloat(cs.paddingRight) || 0;
      dx = hb.left + pl + (hb.width - pl - pr) / 2 - (db.left + db.width / 2);
    }
    ava.style.setProperty('--avx', dx.toFixed(1) + 'px');
  }

  buildRoute(W, ph, cl) {
    const B = (sel) => {
      const el = this.q(sel);
      return el ? this.box(el) : { x: 0, y: 0, w: 0, h: 0 };
    };
    const plane = this.q('[data-plane]');
    const pw = plane ? plane.offsetWidth : 150;
    this.pw = pw;
    const smallH = (pw * 0.52 * 272) / 418;
    const cx = W / 2;

    // 壁纸完整显示时，纸飞机停在原画里的位置。
    const hw = Math.min(W, (ph * 16) / 9),
      hh = (hw * 9) / 16;
    const K0 = [W - hw + hw * 0.2902, Math.max((pw * 272) / 418 / 2 + 8, ph - hh + hh * 0.0826)];
    const qb = B('[data-quote]'),
      desk = B('[data-desk]');
    const K1 = [
      qb.x + qb.w * 0.6,
      Math.min(qb.y + qb.h + smallH / 2 + 30, 2 * ph - smallH / 2 - 30),
    ];
    const rw = B('[data-runway]');
    const K2 = [rw.x, rw.y + 1],
      K3 = [rw.x + rw.w, rw.y + 1];
    const ag = B('[data-aigrid]');
    const gc = ag.w ? Math.round((ag.x + ag.w / 2) * 2) / 2 : cx;
    this.gapC = gc;
    const K4 = [gc, 3 * ph + 48];
    const K5 = [cx + Math.min(180, W * 0.1), 4 * ph + 48];
    const al = B('[data-askl]');
    const gapX = al.x + al.w + 28;
    const K6 = [gapX, 5 * ph + 50];
    const land = B('[data-land]');
    const K7 = [land.x + land.w * 0.42, land.y + land.h - 15 - smallH * 0.42];

    const deskBottom = desk.y + desk.h;
    const pts = [
      { p: K0, k: 0 },
      { p: [W * 0.56, ph * 0.46] },
      { p: [Math.min(W - 60, qb.x + qb.w + 50), qb.y + qb.h * 0.45] },
      { p: K1, k: 1 },
      {
        p: [
          Math.max(desk.x + desk.w * 1.1, qb.x + qb.w * 0.2),
          Math.max(deskBottom + 46, 2 * ph - 44),
        ],
      },
      { p: [Math.max(26, cl - 96), 2 * ph - 40] },
      { p: K2, k: 2, tin: 'h' },
      { p: K3, k: 3, tout: 'h', line: true },
      { p: [Math.min(W - 30, K3[0] + 130), 2 * ph + ph * 0.5] },
      { p: [Math.min(W - 60, K3[0] + 40), 3 * ph - 20] },
      { p: K4, k: 4 },
      { p: [gc, ag.y - 6], v: 1 },
      { p: [gc, ag.y + ag.h + 6], v: 1, line: true },
      { p: K5, k: 5 },
      { p: K6, k: 6 },
      {
        p: [
          Math.max(K7[0] + 120, W - Math.max(40, (W - (al.x + al.w)) * 0.12)),
          5 * ph + ph * 0.56,
        ],
      },
      { p: K7, k: 7 },
    ];
    const clean = pts;
    this.K = [K0, K1, K2, K3, K4, K5, K6, K7];

    const f = (n) => Math.round(n * 10) / 10;
    const P = clean.map((o) => o.p);
    const tan = (i) => {
      const o = clean[i];
      if (o.tin === 'h' || o.tout === 'h') {
        const nb = o.tin === 'h' ? P[i - 1] : P[i + 1];
        const d = Math.max(90, Math.hypot(nb[0] - P[i][0], nb[1] - P[i][1]) * 0.9);
        return [d, 0];
      }
      const a = P[Math.max(0, i - 1)],
        b = P[Math.min(P.length - 1, i + 1)];
      const s = i === 0 || i === P.length - 1 ? 1 : 0.5;
      const t = [(b[0] - a[0]) * s, (b[1] - a[1]) * s];
      const dPrev = i > 0 ? Math.hypot(P[i][0] - a[0], P[i][1] - a[1]) : 1e9,
        dNext = i < P.length - 1 ? Math.hypot(b[0] - P[i][0], b[1] - P[i][1]) : 1e9;
      if (o.v) {
        // 竖直航点：切线强制竖直（AI 页两张截图中间那条缝）
        const dy = Math.min(Math.abs(P[i][1] - a[1]) || 1e9, Math.abs(b[1] - P[i][1]) || 1e9);
        return [0, Math.min(1.5 * dy, 240)];
      }
      if (o.k !== undefined && o.k > 0 && o.k < 7) {
        // 停靠点：切线放平，停稳时机身是平的
        const sx = t[0] >= 0 ? 1 : -1;
        return [
          sx * Math.min(Math.max(160, Math.abs(t[0]) * 0.9), 1.2 * Math.min(dPrev, dNext)),
          t[1] * 0.12,
        ];
      }
      return t;
    };
    const pieces = [];
    for (let i = 0; i < P.length - 1; i++) {
      if (clean[i + 1].line) {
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
    const calc = this.q('[data-calc]');
    if (!calc) return;
    // 每个停靠点之间的一段单独量长度
    const kIdx = [];
    clean.forEach((o, i) => {
      if (o.k !== undefined) kIdx.push(i);
    });
    const segD = [];
    for (let s = 0; s < kIdx.length - 1; s++) {
      let d = 'M' + f(P[kIdx[s]][0]) + ' ' + f(P[kIdx[s]][1]);
      for (let i = kIdx[s]; i < kIdx[s + 1]; i++) d += pieces[i];
      segD.push(d);
    }
    this.segL = segD.map((d) => {
      calc.setAttribute('d', d);
      return calc.getTotalLength();
    });
    this.cum = [0];
    for (let s = 0; s < this.segL.length; s++) this.cum.push(this.cum[s] + this.segL[s]);
    // 整条航线写成一个子路径（多个 M 会让虚线和已飞线在每段重新开始）
    const full = 'M' + f(P[0][0]) + ' ' + f(P[0][1]) + pieces.join('');
    calc.setAttribute('d', full);
    this.L = calc.getTotalLength();
    this.calc = calc;
    this.qa('[data-route]').forEach((p) => p.setAttribute('d', full));
    this.flown = this.qa('[data-flown]');
    this.flown.forEach((p) => {
      p.setAttribute('d', full);
      p.style.strokeDasharray = this.L.toFixed(1) + ' ' + (this.L + 20).toFixed(1);
    });
    const g = this.q('[data-trail-g]');
    if (g) g.setAttribute('transform', 'translate(0,' + -ph + ')');
    this.pathReady = true;
    this.lastL = -1;
  }

  lenAt(u) {
    u = this.clamp(u, 0, 7);
    const i = Math.min(6, Math.floor(u));
    return this.cum[i] + (u - i) * this.segL[i];
  }

  /* ---------- 翻页 ---------- */
  showNav(on) {
    this.root.toggleAttribute('data-nav', on);
  }

  ease(t) {
    return 1 - Math.pow(1 - Math.pow(t, 1.18), 3.6);
  }

  go(n, instant = false) {
    if (this.mode !== 'paged') return;
    n = this.clamp(Math.round(n), 0, this.pages.length - 1);
    if (n === this.page && !this.anim && !instant) return;
    const from = this.page;
    const hEnd = n > 2 ? 1 : n < 2 ? 0 : from > 2 || this.p > 2 ? 1 : 0;
    this.hTarget = hEnd * this.travel;
    const uFrom = this.u,
      uTo = n + (n >= 2 ? hEnd : 0);
    this.page = n;
    this.root.setAttribute('data-page', String(n));
    const plane = this.q('[data-plane]');
    if (plane) plane.removeAttribute('data-landed');
    clearTimeout(this.revealTimer);
    for (let k = Math.min(from, n) + 1; k < Math.max(from, n); k++) this.reveal(k, true);
    if (n !== 1) this.endIntro(true);
    else this.startIntro(!instant);
    if (this.reduced || instant) {
      this.anim = null;
      this.p = n;
      this.u = uTo;
      this.hx = this.hTarget;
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

  arrive(n) {
    if (n === 6) {
      const plane = this.q('[data-plane]');
      if (plane) plane.setAttribute('data-landed', '1');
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
    const gap = now - this.wt,
      prevA = this.wa;
    this.wt = now;
    this.wa = Math.abs(dy);
    // 一串连续的滚轮里：先连着三次没变大（惯性在衰减，或鼠标匀速一格格滚），之后突然明显变大，才算用户重新发了一次力
    if (gap >= 300) this.dec = 0;
    const push = gap >= 300 || ((this.dec || 0) >= 3 && this.wa > prevA + 2 && this.wa >= 6);
    if (this.wa <= prevA) this.dec = (this.dec || 0) + 1;
    else if (push) this.dec = 0;
    if (this.anim) return;
    const since = now - this.flipEnd;
    const fresh =
      since < 1600 ? gap >= 120 || Math.abs(dy) > prevA + 2 : Math.abs(dy) + Math.abs(dx) >= 4;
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
    if (this.page === 2 && this.travel > 0) {
      const d = Math.abs(dx) > Math.abs(dy) ? dx : dy;
      if (d !== 0 && (d > 0 ? this.hTarget < this.travel - 0.5 : this.hTarget > 0.5)) {
        this.hTarget = this.clamp(this.hTarget + d, 0, this.travel);
        this.chain = 'h';
        this.kick();
        return;
      }
      if (this.chain === 'h' && !push) return;
    }
    if (dy === 0) return;
    if (this.chain && !push) return;
    this.chain = '';
    if (!fresh) return;
    this.go(this.page + (dy > 0 ? 1 : -1));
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
    if (
      this.page === 2 &&
      this.travel > 0 &&
      (dir > 0 ? this.hTarget < this.travel - 0.5 : this.hTarget > 0.5)
    ) {
      this.hTarget = this.clamp(this.hTarget + dir * this.W * 0.55, 0, this.travel);
      this.kick();
      return;
    }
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
    if (this.page === 2 && !this.anim && this.travel > 0) {
      const d = Math.abs(ddx) > Math.abs(ddy) ? ddx : ddy;
      if (d > 0 ? this.hTarget < this.travel - 0.5 : this.hTarget > 0.5) {
        this.hTarget = this.clamp(this.hTarget + d * 1.4, 0, this.travel);
        this.tUsedH = true;
        this.kick();
      }
    }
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
    const pg = e.target && e.target.closest ? e.target.closest('[data-page]') : null;
    const i = pg ? this.pages.indexOf(pg) : -1;
    this.root.scrollTop = 0;
    this.root.scrollLeft = 0;
    if (pg) {
      pg.scrollTop = 0;
      pg.scrollLeft = 0;
    }
    if (i >= 0 && (i !== this.page || this.anim)) this.go(i, true);
    const tr = this.q('[data-track]');
    if (i === 2 && tr && tr.contains(e.target) && this.travel > 0) {
      const r = e.target.getBoundingClientRect();
      if (r.right > this.W - this.cl || r.left < this.cl) {
        this.hTarget = this.clamp(this.hTarget + r.left - this.W / 2, 0, this.travel);
        this.kick();
      }
    }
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
    else if (
      this.mode === 'paged' &&
      t &&
      t.hasAttribute &&
      (t.hasAttribute('data-page') || t.hasAttribute('data-trackwrap'))
    ) {
      t.scrollTop = 0;
      t.scrollLeft = 0;
    } else if (this.mode === 'free') this.kick();
  }

  updVs(el) {
    const max = el.scrollHeight - el.clientHeight;
    el.toggleAttribute('data-ov', max > 2);
    if (max > 2 && el.getAttribute('role') === 'region') el.tabIndex = 0;
    else el.removeAttribute('tabindex');
    el.toggleAttribute('data-top', el.scrollTop > 2);
    el.toggleAttribute('data-end', el.scrollTop >= max - 2);
  }

  /* ---------- 提问墙 ---------- */
  async loadWall() {
    let notes;
    try {
      const response = await fetch('assets/data/wall.json');
      if (!response.ok) return;
      notes = await response.json();
    } catch {
      return;
    }
    if (!Array.isArray(notes) || !notes.length) return;

    const wall = this.q('[data-wall]');
    const [colA, colB] = this.qa('[data-col]', wall);
    const template = wall.querySelector('.kd-note-a').parentElement;
    const tones = ['white', 'sky', 'sun'];
    const tilts = ['1.8deg', '-1.4deg', '1.2deg', '-1.1deg'];
    for (const [index, { q, a }] of notes.entries()) {
      const note = template.cloneNode(true);
      note.dataset.tone = tones[index % tones.length];
      note.dataset.fresh = '';
      note.style.setProperty('--tilt', tilts[index % tilts.length]);
      note.querySelector('.kd-note-q').textContent = q;
      const answer = note.querySelector('.kd-note-a');
      answer.replaceChildren(
        answer.querySelector('img'),
        answer.querySelector('b'),
        document.createTextNode(a),
      );
      const col = colA.offsetHeight <= colB.offsetHeight ? colA : colB;
      col.append(note);
    }
    this.orderWallColumn(colA);
    this.orderWallColumn(colB);
    this.updVs(wall);
  }

  orderWallColumn(col) {
    const offset = col.dataset.col === 'b' ? 1 : 0;
    this.qa('.kd-note:not([hidden])', col).forEach((note, index) => {
      note.style.setProperty('--i', index * 2 + offset);
    });
  }

  tossNote() {
    const text = this.draft.value.trim();
    if (!text || this.sending) return;
    const wrap = this.q('[data-ask]'),
      btn = this.tossButton,
      wall = this.q('[data-wall]'),
      plane = this.q('[data-toss]');
    const col = this.noteCount % 2 ? 'b' : 'a';
    const colEl = this.q('[data-col="' + col + '"]');
    const id = this.noteCount + 1;
    const add = () => {
      const note = document.createElement('article');
      note.className = 'kd-note';
      note.dataset.tone = 'white';
      note.dataset.fresh = id % 2 ? 'a' : 'b';
      note.style.setProperty('--tilt', id % 2 ? '1.2deg' : '-1.3deg');
      note.innerHTML =
        '<i class="kd-pin" aria-hidden="true"></i><i class="kd-tape" aria-hidden="true"></i><h3 class="kd-note-q"></h3><p class="kd-note-w"><a target="_blank" rel="noopener">去 GitHub 提交，砍刀才收得到</a></p>';
      note.querySelector('.kd-note-q').textContent = text;
      note.querySelector('.kd-note-w a').href =
        'https://github.com/DarkKandaoMaster/darkkandaomaster.github.io/issues/new?title=' +
        encodeURIComponent('提问：' + text);
      const previous = wall.querySelector('.kd-note[data-fresh]:not([data-fresh=""])');
      if (previous) previous.dataset.fresh = '';
      colEl.prepend(note);
      this.orderWallColumn(colEl);
      this.noteCount = id;
      this.sending = false;
      this.updateDraft();
      requestAnimationFrame(() => this.updVs(wall));
    };
    this.sending = true;
    this.updateDraft();
    setTimeout(() => {
      this.draft.value = '';
      this.updateDraft();
    }, 260);
    wall.scrollTop = 0;
    if (this.vsEl === wall) this.vsEl = null;
    if (!wrap || !btn || !colEl || !plane || this.reduced) {
      setTimeout(add, 280);
      return;
    }
    const wr = wrap.getBoundingClientRect(),
      br = btn.getBoundingClientRect(),
      cr = colEl.getBoundingClientRect();
    const pw = plane.offsetWidth,
      phh = (pw * 272) / 418;
    const sx = br.left - wr.left + br.width * 0.24,
      sy = br.top - wr.top + br.height * 0.5;
    const ex = cr.left - wr.left + cr.width * 0.5,
      ey = cr.top - wr.top + (col === 'b' ? 40 : 0) + 46;
    const mx = (sx + ex) / 2,
      my = Math.min(sy, ey) - Math.max(90, Math.abs(ex - sx) * 0.32);
    const t0 = performance.now(),
      dur = 860;
    const step = () => {
      const t = this.clamp((performance.now() - t0) / dur, 0, 1);
      const e = 1 - Math.pow(1 - t, 2.2);
      const x = (1 - e) * (1 - e) * sx + 2 * (1 - e) * e * mx + e * e * ex;
      const y = (1 - e) * (1 - e) * sy + 2 * (1 - e) * e * my + e * e * ey;
      const dx = 2 * (1 - e) * (mx - sx) + 2 * e * (ex - mx),
        dy = 2 * (1 - e) * (my - sy) + 2 * e * (ey - my);
      const ang = (Math.atan2(dy, dx) * 180) / Math.PI;
      const right = Math.cos((ang * Math.PI) / 180) >= 0;
      const rot = right ? ang + 17 : ang - 197;
      const sc = 1 - 0.28 * e;
      plane.style.opacity = String(
        t < 0.08 ? t / 0.08 : t > 0.86 ? Math.max(0, (1 - t) / 0.14) : 1,
      );
      plane.style.transform =
        'translate3d(' +
        (x - pw / 2).toFixed(1) +
        'px,' +
        (y - phh / 2).toFixed(1) +
        'px,0) rotate(' +
        rot.toFixed(1) +
        'deg) scale(' +
        (right ? -sc : sc).toFixed(3) +
        ',' +
        sc.toFixed(3) +
        ')';
      if (t < 1) requestAnimationFrame(step);
      else {
        plane.style.opacity = '0';
        add();
      }
    };
    requestAnimationFrame(step);
  }

  /* ---------- 每帧 ---------- */
  kick() {
    if (!this.raf) this.raf = requestAnimationFrame(this.tick);
  }

  frame() {
    this.raf = 0;
    const root = this.root;
    if (!root) return;
    const now = performance.now();
    let again = false;

    this.mx += (this.tmx - this.mx) * 0.08;
    this.my += (this.tmy - this.my) * 0.08;
    if (Math.abs(this.tmx - this.mx) + Math.abs(this.tmy - this.my) > 0.002) again = true;
    if (!this.reduced) {
      root.style.setProperty('--mx', this.mx.toFixed(4));
      root.style.setProperty('--my', this.my.toFixed(4));
    }

    if (this.vsEl) {
      const el = this.vsEl,
        cur = el.scrollTop,
        d = this.vsTarget - cur;
      if (Math.abs(d) < 1) {
        el.scrollTop = this.vsTarget;
        this.vsEl = null;
      } else {
        let s = d * 0.24;
        if (Math.abs(s) < 1) s = d > 0 ? 1 : -1;
        el.scrollTop = cur + s;
        again = true;
      }
      this.updVs(el);
    }

    const track = this.q('[data-track]'),
      bar = this.q('[data-runway-bar]');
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
      if (!this.reduced && Math.abs(this.hTarget - this.hx) > 0.3) {
        this.hx += (this.hTarget - this.hx) * 0.16;
        again = true;
      } else this.hx = this.hTarget;
      this.h = this.travel > 0 ? this.hx / this.travel : this.page > 2 ? 1 : 0;
      if (!this.anim) this.u = this.p + (this.p >= 2 ? this.h : 0);
      const ph = this.ph;
      if (this.stage)
        this.stage.style.transform = 'translate3d(0,' + (-this.p * ph).toFixed(2) + 'px,0)';
      root.style.setProperty('--hp', this.reduced ? '0' : this.clamp(this.p, 0, 1).toFixed(4));
      const navOn = this.p > 0.5;
      if (navOn !== root.hasAttribute('data-nav')) this.showNav(navOn);
      if (track) track.style.transform = 'translate3d(' + (-this.hx).toFixed(2) + 'px,0,0)';
      if (bar) bar.style.transform = 'scaleX(' + this.h.toFixed(4) + ')';
    } else if (this.mode === 'free') {
      const r = root.getBoundingClientRect();
      const s = Math.max(0, -r.top);
      root.style.setProperty('--hp', this.reduced ? '0' : this.clamp(s / this.ph, 0, 1).toFixed(4));
      const navOn = s > this.ph * 0.5;
      if (navOn !== root.hasAttribute('data-nav')) this.showNav(navOn);
      const wrap = this.q('[data-trackwrap]');
      if (wrap && bar) {
        const max = wrap.scrollWidth - wrap.clientWidth;
        bar.style.transform =
          'scaleX(' + (0.12 + 0.88 * (max > 0 ? wrap.scrollLeft / max : 0)).toFixed(4) + ')';
      }
      this.u = 0;
    }

    if (this.pathReady) {
      if (this.placePlane()) again = true;
    }
    if (again) this.kick();
  }

  placePlane() {
    const plane = this.q('[data-plane]');
    if (!plane || !this.calc) return false;
    const u = this.reduced ? this.page + (this.page >= 2 ? this.h : 0) : this.u;
    const l = this.lenAt(u);
    const p = this.calc.getPointAtLength(l);
    const a = this.calc.getPointAtLength(Math.max(0, l - 6)),
      b = this.calc.getPointAtLength(Math.min(this.L, l + 6));
    let ang = (Math.atan2(b.y - a.y, b.x - a.x) * 180) / Math.PI;
    if (u >= 2 && u <= 3) ang = 0;
    if (l < 2) ang = 197;
    if (l > this.L - 2) ang = Math.cos((ang * Math.PI) / 180) >= 0 ? 6 : 174;
    const c = Math.cos((ang * Math.PI) / 180);
    if (c > 0.18) this.flipT = -1;
    else if (c < -0.18) this.flipT = 1;
    else if (!this.flipT) this.flipT = 1;
    let rotT = this.flipT > 0 ? ang - 197 : ang + 17;
    while (rotT > 180) rotT -= 360;
    while (rotT < -180) rotT += 360;
    rotT = this.flipT > 0 ? this.clamp(rotT, -78, 38) : this.clamp(rotT, -38, 78);
    if (this.first === undefined || this.reduced) {
      this.first = 1;
      this.rot = rotT;
      this.flip = this.flipT;
    }
    this.rot += (rotT - this.rot) * 0.14;
    this.flip += (this.flipT - this.flip) * 0.16;
    const moving = Math.abs(rotT - this.rot) > 0.2 || Math.abs(this.flipT - this.flip) > 0.01;
    const k = this.clamp(u, 0, 1),
      sm = k * k * (3 - 2 * k);
    const sc = u >= 2 && u <= 3 ? 0.5 : 1 - 0.48 * sm;
    const w = plane.offsetWidth,
      hh = (w * 272) / 418;
    const fx = Math.abs(this.flip) < 0.08 ? (this.flip < 0 ? -0.08 : 0.08) : this.flip;
    plane.style.transform =
      'translate3d(' +
      (p.x - w / 2).toFixed(1) +
      'px,' +
      (p.y - hh / 2).toFixed(1) +
      'px,0) rotate(' +
      this.rot.toFixed(2) +
      'deg) scale(' +
      (sc * fx).toFixed(3) +
      ',' +
      sc.toFixed(3) +
      ')';
    if (Math.abs(l - this.lastL) > 0.05) {
      this.lastL = l;
      const off = Math.max(0, this.L - l).toFixed(1);
      this.flown.forEach((pth) => {
        pth.style.strokeDashoffset = off;
      });
    }
    return moving;
  }
}

new Home(document.querySelector('.kd'));

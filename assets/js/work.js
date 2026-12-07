const patLines = [
  '欢迎来玩～',
  '上面的按钮可以筛选。',
  '房间里有一扇门，点开看看。',
  'DarkKandaoMaster是最强的！！',
];

class WorkPage {
  constructor(root) {
    this.root = root;
    this.reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
    this.groups = this.q('.kd-groups');
    this.filterWrap = this.q('.kd-fwrap');
    this.filterBar = this.q('[data-fbar]');
    this.filterBubble = this.q('[data-fbubble]');
    this.filterButtons = Array.from(this.filterBar.querySelectorAll('[data-f]'));
    this.nav = this.q('.kd-nav');
    this.navBubble = this.q('[data-nav-bubble]');
    this.currentNav = this.nav.querySelector('[aria-current="page"]');
    this.patButton = this.q('.kd-pat');
    this.patBubble = this.q('.kd-bubble');
    this.skills = this.q('#skills');
    this.foot = this.q('[data-foot]');
    this.plane = this.q('[data-plane]');

    this.selectedFilter = 'all';
    this.generation = 'a';
    this.counted = new Set();
    this.pats = 0;
    this.mx = 0;
    this.my = 0;
    this.tmx = 0;
    this.tmy = 0;
    this.rot = 0;
    this.flip = 1;
    this.lastS = 0;
    this.tick = () => this.frame();
  }

  q(selector) {
    return this.root.querySelector(selector);
  }

  clamp(value, min, max) {
    return Math.min(max, Math.max(min, value));
  }

  start() {
    this.root.dataset.js = '1';
    if (this.reduced) this.root.dataset.reduced = '1';
    this.layout();
    this.setupReveal();
    this.introOn = !this.reduced;
    this.t0 = performance.now() + 420;
    requestAnimationFrame(() => {
      this.root.dataset.go = '1';
      this.q('[data-navwrap]').dataset.go = '1';
    });

    document.addEventListener('scroll', () => this.kick(), { capture: true, passive: true });
    window.addEventListener('resize', () => this.scheduleLayout());
    if (!this.reduced) {
      window.addEventListener(
        'pointermove',
        (event) => {
          this.tmx = (event.clientX / innerWidth) * 2 - 1;
          this.tmy = (event.clientY / Math.min(innerHeight, 1200)) * 2 - 1;
          this.kick();
        },
        { passive: true },
      );
      this.setupPointerEffects();
    }
    if (window.ResizeObserver) {
      this.resizeObserver = new ResizeObserver(() => this.scheduleLayout());
      this.resizeObserver.observe(this.root);
    }
    document.fonts.ready.then(() => this.scheduleLayout());

    const navLinks = this.nav.querySelectorAll('a');
    for (const link of navLinks) {
      link.addEventListener('pointerenter', () => this.bubbleTo(link));
      link.addEventListener('focus', () => this.bubbleTo(link));
    }
    this.nav.addEventListener('pointerleave', () => this.restoreNavBubble());
    this.nav.addEventListener('focusout', (event) => {
      if (!this.nav.contains(event.relatedTarget)) this.bubbleTo(this.currentNav);
    });
    this.bubbleTo(this.currentNav);

    for (const button of this.filterButtons) {
      button.disabled = false;
      button.addEventListener('click', () => this.pickFilter(button.dataset.f));
    }
    this.filterBubbleTo(true);
    window.addEventListener('hashchange', () => this.showScriptsAnchor());

    this.patButton.disabled = false;
    this.patButton.addEventListener('click', () => this.pat());
    this.kick();
  }

  setupPointerEffects() {
    for (const stage of this.root.querySelectorAll('.kd-stage')) {
      stage.addEventListener(
        'pointermove',
        (event) => {
          const rect = stage.getBoundingClientRect();
          stage.style.setProperty(
            '--rx',
            (((event.clientX - rect.left) / rect.width) * 2 - 1).toFixed(3),
          );
          stage.style.setProperty(
            '--ry',
            (((event.clientY - rect.top) / rect.height) * 2 - 1).toFixed(3),
          );
        },
        { passive: true },
      );
      stage.addEventListener('pointerleave', () => {
        stage.style.setProperty('--rx', '0');
        stage.style.setProperty('--ry', '0');
      });
    }
    for (const card of this.root.querySelectorAll('.kd-rc')) {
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

  restoreNavBubble() {
    this.bubbleTo(this.nav.querySelector('a:focus-visible') || this.currentNav);
  }

  bubbleTo(link) {
    this.navBubble.style.width = link.offsetWidth + 'px';
    this.navBubble.style.transform = `translate3d(${link.offsetLeft}px,0,0)`;
    this.navBubble.style.opacity = '1';
  }

  filterBubbleTo(still = false) {
    const button = this.filterButtons.find((item) => item.dataset.f === this.selectedFilter);
    if (still) this.filterBar.dataset.still = '1';
    this.filterBubble.style.width = button.offsetWidth + 'px';
    this.filterBubble.style.height = button.offsetHeight + 'px';
    this.filterBubble.style.transform = `translate3d(${button.offsetLeft}px,${button.offsetTop}px,0)`;
    this.filterBubble.style.opacity = '1';
    if (still)
      requestAnimationFrame(() => requestAnimationFrame(() => delete this.filterBar.dataset.still));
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

  pat() {
    this.patBubble.hidden = false;
    this.patBubble.textContent = patLines[this.pats % patLines.length];
    this.pats += 1;
    this.patButton.dataset.k = this.patButton.dataset.k === 'a' ? 'b' : 'a';
    clearTimeout(this.bubbleTimer);
    this.bubbleTimer = setTimeout(() => {
      this.patBubble.hidden = true;
    }, 2800);
  }

  countUp(element) {
    if (this.counted.has(element)) return;
    this.counted.add(element);
    if (this.reduced) return;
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

  setupReveal() {
    const selector = '[data-rv],[data-io],[data-stats]';
    const elements = this.root.querySelectorAll(selector);
    const reveal = (element) => {
      if (!element.hasAttribute('data-in')) element.dataset.in = '1';
      if (element.hasAttribute('data-stats')) this.countUp(element);
      this.revealObserver?.unobserve(element);
    };
    if (this.reduced || !window.IntersectionObserver) {
      elements.forEach(reveal);
      return;
    }
    // 元素露出 20%，或露出 20% 视口高度时，只播放一次进场。
    this.revealObserver = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (
            entry.isIntersecting &&
            (entry.intersectionRatio >= 0.199 || entry.intersectionRect.height >= innerHeight * 0.2)
          ) {
            reveal(entry.target);
          }
        }
      },
      { threshold: Array.from({ length: 21 }, (_, index) => index / 100) },
    );
    elements.forEach((element) => this.revealObserver.observe(element));

    // 键盘进入卡片或操作区时，一并揭开包住焦点的进场层。
    this.root.addEventListener('focusin', (event) => {
      if (!event.target.matches(':focus-visible')) return;
      for (let element = event.target; element !== this.root; element = element.parentElement) {
        if (element.matches(selector)) reveal(element);
      }
    });
  }

  scheduleLayout() {
    clearTimeout(this.layoutTimer);
    this.layoutTimer = setTimeout(() => {
      this.layout();
      this.restoreNavBubble();
      this.filterBubbleTo(true);
      this.kick();
    }, 90);
  }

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

  layout() {
    const root = this.root;
    if (!root) return;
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
    const sk = rect(this.q('[data-sec="skills"]')),
      skIn = rect(this.q('[data-skin]'));
    const footEl = this.foot,
      foot = rect(footEl),
      plEl = this.plane;
    const wide = !!(wpEl1 && wpEl1.offsetWidth > 0);
    const headB = head.y + head.h;
    // 终点：页脚上边那条线（靠右三分之一处），飞机机腹贴着线
    const pw = (plEl ? plEl.offsetWidth : 160) * 0.64,
      ph = (pw * 272) / 418;
    const lineY = foot.y + 0.5,
      landX = foot.x + foot.w * 0.72;
    const landPt = [landX, lineY - ph * 0.3];
    const rwEl = footEl ? footEl.querySelector('.kd-runway') : null;
    if (rwEl) {
      const rw = Math.round(pw * 2.3);
      rwEl.style.setProperty('--rww', rw + 'px');
      rwEl.style.setProperty('--rwl', Math.round(landX - foot.x - rw * 0.42) + 'px');
    }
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
        [lane, sk.y + sk.h - 60, 'v'],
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
        [edge, sk.y + sk.h - 40, 'v'],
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

  kick() {
    if (!this.raf) this.raf = requestAnimationFrame(this.tick);
  }

  frame() {
    this.raf = 0;
    const root = this.root;
    if (!root || !this.pathReady) return;
    const rr = root.getBoundingClientRect();
    const s = Math.max(0, -rr.top);
    let again = false;

    this.mx += (this.tmx - this.mx) * 0.08;
    this.my += (this.tmy - this.my) * 0.08;
    if (Math.abs(this.tmx - this.mx) + Math.abs(this.tmy - this.my) > 0.002) again = true;
    if (!this.reduced) {
      root.style.setProperty('--mx', this.mx.toFixed(4));
      root.style.setProperty('--my', this.my.toFixed(4));
    }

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

    const plane = this.plane;
    if (plane) {
      const moving = !this.reduced;
      const l = moving ? this.lenAtY(this.targetY(s)) : 0;
      const p = this.calc.getPointAtLength(l);
      const a = this.calc.getPointAtLength(Math.max(0, l - 6)),
        b = this.calc.getPointAtLength(Math.min(this.L, l + 6));
      let ang = (Math.atan2(b.y - a.y, b.x - a.x) * 180) / Math.PI;
      if (l > this.L - 2) ang = 172;
      let x = p.x,
        y = p.y,
        sc = l > this.L - 2 ? 0.64 : 0.7,
        intro = 1;
      if (this.introOn) {
        intro = this.clamp((performance.now() - this.t0) / 1900, 0, 1);
        if (intro < 1) {
          const e = 1 - Math.pow(1 - intro, 3),
            u = 1 - e;
          const P0 = [-260, -120],
            C = [p.x - 300, p.y - 150];
          x = u * u * P0[0] + 2 * u * e * C[0] + e * e * p.x;
          y = u * u * P0[1] + 2 * u * e * C[1] + e * e * p.y;
          const dx = 2 * u * (C[0] - P0[0]) + 2 * e * (p.x - C[0]),
            dy = 2 * u * (C[1] - P0[1]) + 2 * e * (p.y - C[1]);
          ang = (Math.atan2(dy, dx) * 180) / Math.PI;
          sc = 0.7 + 0.6 * u;
          again = true;
        } else this.introOn = false;
      }
      const c = Math.cos((ang * Math.PI) / 180);
      if (c > 0.18) this.flipT = -1;
      else if (c < -0.18) this.flipT = 1;
      else if (!this.flipT) this.flipT = 1;
      let rotT = this.flipT > 0 ? ang - 197 : ang + 17;
      while (rotT > 180) rotT -= 360;
      while (rotT < -180) rotT += 360;
      rotT = this.flipT > 0 ? this.clamp(rotT, -78, 38) : this.clamp(rotT, -38, 78);
      if (this.first === undefined) {
        this.first = 1;
        this.rot = rotT;
        this.flip = this.flipT;
      }
      this.rot += (rotT - this.rot) * 0.14;
      this.flip += (this.flipT - this.flip) * 0.16;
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
        const lit = flying && p.y >= wp.y - 4;
        if (lit !== !!wp.lit) {
          wp.lit = lit;
          wp.el.toggleAttribute('data-lit', lit);
        }
      });
      const landed = flying && l > this.L - 3;
      if (landed !== !!this.landed) {
        this.landed = landed;
        plane.toggleAttribute('data-landed', landed);
        const footEl = this.foot;
        if (footEl) footEl.toggleAttribute('data-landed', landed);
      }
    }
    if (again) this.kick();
  }
}

new WorkPage(document.querySelector('.kd')).start();

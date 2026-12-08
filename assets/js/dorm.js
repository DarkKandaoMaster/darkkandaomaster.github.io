// 接入人数接口时，从本模块导入 setOnline(n)。n 包含当前访客，不含常驻站长；未知时传 null。
// 人数只决定本地访客和盘旋飞机的数量，各小人的位置和动作由本页决定。
const idleSeconds = 10;
const cap = 8;
const planeSrc = 'assets/img/kd/plane.webp';

class Dorm {
  constructor(root) {
    this.root = root;
    this.scene = this.q('.kd-scene');
    this.stage = this.q('.kd-stage');
    this.reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    this.FY = [618, 388];
    this.SX0 = 214;
    this.SX1 = 420;
    this.SN = 10;
    this.SR = 23;
    this.RANGE = [
      [150, 1052],
      [436, 1052],
    ];
    this.DOOR = 173;
    this.DESK = 455;
    this.NSKY = 40;
    this.NTHROW = 48;
    this.hostLines = [
      '欢迎来玩～',
      '作品在一楼的陈列室。',
      '阳台可以扔纸飞机。',
      'DarkKandaoMaster是最强的！！',
    ];
    // 访客打招呼时站长的回应，轮流说
    this.hostReplies = ['你好呀～', '嗨，随便逛逛吧！', '欢迎欢迎～'];
    this.replyI = 0;
    this.visLines = ['…', '！', '～', '好耶'];
    this.hairs = [
      '#4A3328',
      '#7A5240',
      '#F2C27B',
      '#E8958A',
      '#8FB6E8',
      '#B9A4E6',
      '#2E3A58',
      '#D98C5F',
    ];
    this.shirts = [
      '#FFD7A8',
      '#CFE3FA',
      '#FFFFFF',
      '#F6C1C1',
      '#BFD3F2',
      '#FFE7A0',
      '#D9D3F5',
      '#F9B98A',
    ];
    this.hostI = 0;
    this.idleLast = [];
    this.mx = 0;
    this.my = 0;
    this.tmx = 0;
    this.tmy = 0;
    this.tick = (now) => this.frame(now);

    this.online = null;
    this.onlinePanel = null;
    this.skyEls = [];
    this.skyP = [];
    this.throws = [];
    this.visitors = [];
    this.visitorId = 0;
    this.actors = {};
    this.you = this.mkActor('you', this.DOOR + 40, 0);
    this.you.face = 1;
    this.host = this.mkActor('host', this.DESK, 1);
    this.host.face = 1;
    this.host.pose = 'sit';
    this.host.yOff = -16;
    this.host.act = 'type';
    this.host.mode = 'desk';
    this.bindActor(this.you, this.q('[data-pid="you"]'));
    this.bindActor(this.host, this.q('[data-pid="host"]'));

    const exhibits = this.root.querySelectorAll('.kd-exhibits dt');
    this.exhibits = {
      qs: { x: 830, details: exhibits[0], href: 'work.html#quicksay' },
      lh: { x: 925, details: exhibits[1], href: 'work.html#linehush' },
      sk: { x: 1020, details: exhibits[2], href: 'work.html#skills' },
    };
    this.card = this.q('[data-card]');
    this.cardId = '';
    this.sitButton = this.q('.kd-act[aria-pressed]');
  }

  q(selector) {
    return this.root.querySelector(selector);
  }
  clamp(value, min, max) {
    return Math.min(max, Math.max(min, value));
  }
  pick(values) {
    return values[Math.floor(Math.random() * values.length)];
  }

  mount() {
    this.root.dataset.js = '1';
    if (this.reduced) this.root.dataset.reduced = '1';
    this.layout();
    this.bindControls();

    const enter = () => {
      this.root.dataset.go = '1';
      this.q('[data-navwrap]').dataset.go = '1';
    };
    if (this.reduced) enter();
    else setTimeout(enter, 60);
    setTimeout(() => this.openDoor(), 900);

    window.addEventListener(
      'pointermove',
      (event) => {
        this.tmx = (event.clientX / window.innerWidth) * 2 - 1;
        this.tmy = (event.clientY / window.innerHeight) * 2 - 1;
      },
      { passive: true },
    );
    window.addEventListener('resize', () => this.layout());
    if (window.ResizeObserver) new ResizeObserver(() => this.layout()).observe(this.scene);
    this.host.next = performance.now() + 9000;
    // 小人的进场动画（延迟 0.95 秒 + 0.75 秒）放完再开口
    this.hintT = setTimeout(
      () => {
        this.hint = true;
        this.say(this.you, '点地板，我就走过去', 4000);
      },
      this.reduced ? 0 : 1800,
    );
    this.armIdle();
    requestAnimationFrame(this.tick);
  }

  bindControls() {
    const nav = this.q('.kd-nav');
    nav.addEventListener('mouseleave', () => this.navHome());
    nav.addEventListener('focusout', (event) => {
      if (!nav.contains(event.relatedTarget)) this.navHome();
    });
    for (const link of nav.querySelectorAll('a')) {
      link.addEventListener('mouseenter', () => this.bubbleTo(link));
      link.addEventListener('focus', () => this.bubbleTo(link));
    }

    for (const button of this.root.querySelectorAll('[data-floor]')) {
      button.disabled = false;
      const fl = Number(button.dataset.floor);
      button.addEventListener('click', (event) => {
        this.resetIdle();
        const x =
          event.detail === 0 ? button.offsetLeft + button.offsetWidth / 2 : this.toStage(event).x;
        this.walkYou(x, fl);
      });
      button.addEventListener('pointermove', (event) => this.floorMove(fl, event));
      button.addEventListener('pointerleave', () =>
        this.q('[data-ghost]').removeAttribute('data-on'),
      );
    }

    const onClick = (button, action) => {
      button.disabled = false;
      button.addEventListener('click', (event) => {
        this.resetIdle();
        action(event);
      });
    };
    this.root.querySelectorAll('.kd-frame').forEach((button, i) => {
      onClick(button, () => this.walkYou([620, 700, 788][i], 1));
    });
    for (const button of this.root.querySelectorAll('[data-ex]')) {
      onClick(button, (event) => this.toggleCard(button.dataset.ex, event.detail === 0));
    }
    const actions = [
      () => this.wave(),
      () => this.sitToggle(),
      () => this.jump(),
      () => this.throwPlane(),
    ];
    this.root.querySelectorAll('.kd-act').forEach((button, i) => onClick(button, actions[i]));
    onClick(this.q('.kd-host-btn'), () => this.poke());
    onClick(this.q('.kd-card-x'), () => this.closeCard(true));
    this.q('[data-door]').addEventListener('click', () => this.resetIdle());

    document.addEventListener(
      'pointerdown',
      (event) => {
        if (this.cardId && !event.target.closest('[data-card], [data-ex]')) this.closeCard();
      },
      true,
    );
    this.root.addEventListener('keydown', (event) => {
      if (event.key === 'Escape' && this.cardId) {
        this.resetIdle();
        this.closeCard(true);
      }
    });
  }

  bindActor(actor, el) {
    actor.el = el;
    actor.flipEl = el.querySelector('.kd-flip');
    actor.speech = el.querySelector('.kd-say > span');
    if (actor.act) el.dataset.act = actor.act;
    this.apply(actor);
  }

  // ---------- 布局：舞台按容器等比缩放 ----------
  layout() {
    const W = this.scene.clientWidth,
      H = this.scene.clientHeight;
    const mob = W < 720;
    const top = mob ? 122 : 78,
      bot = mob ? 104 : 74,
      side = mob ? 6 : 30;
    const bx = mob ? 50 : 40,
      bw = mob ? 1096 : 1120,
      by = 16,
      bh = 650;
    const aw = Math.max(100, W - side * 2),
      ah = Math.max(160, H - top - bot);
    const sc = Math.min(aw / bw, ah / bh);
    const tx = (W - bw * sc) / 2 - bx * sc,
      ty = top + (ah - bh * sc) / 2 - by * sc;
    this.stage.style.transform =
      'translate3d(' + tx.toFixed(1) + 'px,' + ty.toFixed(1) + 'px,0) scale(' + sc.toFixed(4) + ')';
    this.root.style.setProperty('--inv', this.clamp(0.92 / sc, 1, 2.1).toFixed(3));
    this.root.toggleAttribute('data-small', sc < 0.6);
    this.lay = { sc, tx, ty, W };
    if (this.cardId) this.positionCard();
    this.navHome();
  }

  navHome() {
    this.bubbleTo(this.q('.kd-nav a[aria-current="page"]'));
  }

  bubbleTo(link) {
    const bubble = this.q('[data-nav-bubble]');
    bubble.style.transform =
      'translate3d(' +
      link.offsetLeft +
      'px,0,0) scaleX(' +
      link.offsetWidth / bubble.offsetWidth +
      ')';
    bubble.style.opacity = '1';
  }

  openDoor() {
    const door = this.q('[data-door]');
    door.setAttribute('data-open', '');
    clearTimeout(this.doorT);
    this.doorT = setTimeout(() => door.removeAttribute('data-open'), 1200);
  }

  mkActor(id, x, fl) {
    const a = {
      id: id,
      x: x,
      y: this.FY[fl],
      fl: fl,
      path: [],
      face: Math.random() < 0.5 ? 1 : -1,
      pose: 'stand',
      yOff: 0,
      act: '',
      k: 'a',
      next: 0,
      el: null,
      flipEl: null,
      leaving: false,
    };
    this.actors[id] = a;
    return a;
  }

  spot(self) {
    let best = null,
      bestD = -1;
    // 落脚点彼此隔开一点，小人和气泡不会挤在一起
    for (let k = 0; k < 28; k++) {
      const fl = Math.random() < 0.5 ? 0 : 1;
      const lo = fl === 0 ? 232 : 476,
        hi = this.RANGE[fl][1];
      const x = lo + Math.random() * (hi - lo);
      let dmin = 1e9;
      for (const id in this.actors) {
        const o = this.actors[id];
        if (o === self) continue;
        const ox = o.path.length ? o.path[o.path.length - 1].x : o.x,
          ofl = o.path.length ? o.path[o.path.length - 1].fl : o.fl;
        if (ofl === fl) dmin = Math.min(dmin, Math.abs(ox - x));
      }
      if (dmin > 108) return { fl: fl, x: x };
      if (dmin > bestD) {
        bestD = dmin;
        best = { fl: fl, x: x };
      }
    }
    return best;
  }

  toStage(e) {
    const r = this.stage.getBoundingClientRect();
    return { x: (e.clientX - r.left) / this.lay.sc, y: (e.clientY - r.top) / this.lay.sc };
  }

  // ---------- 走路：同层直走；跨层先到楼梯，上/下楼，再走过去 ----------
  stairY(x) {
    const u = (x - this.SX0) / (this.SX1 - this.SX0);
    if (u <= 0) return this.FY[0];
    if (u >= 1) return this.FY[1];
    return this.FY[0] - this.SR * Math.ceil(u * this.SN - 1e-6);
  }

  stand(a) {
    if (a.pose === 'sit') {
      a.pose = 'stand';
      a.yOff = 0;
    }
    if (a === this.you) this.syncSit();
    if (a.act === 'type') {
      a.act = '';
      if (a.el) a.el.removeAttribute('data-act');
    }
  }

  go(a, tx, tfl, done) {
    this.stand(a);
    const segs = [];
    let fl = a.fl;
    if (a.path.length && a.path[0].stair) {
      segs.push(a.path[0]);
      fl = a.path[0].fl;
    }
    if (fl !== tfl) {
      const from = fl === 0 ? this.SX0 : this.SX1,
        to = fl === 0 ? this.SX1 : this.SX0;
      segs.push({ x: from, fl: fl });
      segs.push({ x: to, fl: tfl, stair: true });
    }
    segs.push({ x: tx, fl: tfl });
    a.path = segs;
    a.done = done || null;
  }

  arrive(a) {
    const f = a.done;
    a.done = null;
    if (!this.reduced) this.setAct(a, 'land', 520);
    if (f) f();
  }

  step(a, dt) {
    if (a.path.length) {
      if (this.reduced) {
        const last = a.path[a.path.length - 1];
        a.x = last.x;
        a.fl = last.fl;
        a.y = this.FY[a.fl];
        a.path = [];
        this.arrive(a);
      } else {
        const p = a.path[0];
        const sp = (p.stair ? 74 : 118) * (a.id === 'host' ? 0.9 : 1) * (a.leaving ? 1.3 : 1);
        const dx = p.x - a.x,
          d = Math.abs(dx);
        if (d > 0.5) a.face = dx > 0 ? 1 : -1;
        if (d <= sp * dt) {
          a.x = p.x;
          if (p.stair) a.fl = p.fl;
          a.path.shift();
        } else a.x += Math.sign(dx) * sp * dt;
        const ty = p.stair ? this.stairY(a.x) : this.FY[a.fl];
        a.y += (ty - a.y) * Math.min(1, dt * 22);
        if (!a.path.length) {
          a.y = this.FY[a.fl];
          this.arrive(a);
        }
      }
    }
    this.apply(a);
  }

  apply(a) {
    const el = a.el;
    if (!el) return;
    const yv = a.y + (a.pose === 'sit' ? a.yOff : 0);
    const tr = 'translate3d(' + a.x.toFixed(1) + 'px,' + yv.toFixed(1) + 'px,0)';
    if (tr !== a._tr) {
      el.style.transform = tr;
      a._tr = tr;
    }
    const w = a.path.length > 0 && !this.reduced;
    if (w !== a._w) {
      el.toggleAttribute('data-walk', w);
      a._w = w;
    }
    if (a.pose !== a._pose) {
      el.setAttribute('data-pose', a.pose);
      a._pose = a.pose;
    }
    if (a.face !== a._face && a.flipEl) {
      a.flipEl.style.transform = 'scaleX(' + a.face + ')';
      a._face = a.face;
    }
  }

  setAct(a, name, ms) {
    a.k = a.k === 'a' ? 'b' : 'a';
    const v = name + '-' + a.k;
    if (a.el) a.el.setAttribute('data-act', v);
    clearTimeout(a.actT);
    a.actT = setTimeout(() => {
      if (!a.el || a.el.getAttribute('data-act') !== v) return;
      if (a.act) a.el.setAttribute('data-act', a.act);
      else a.el.removeAttribute('data-act');
    }, ms);
  }

  frame(now) {
    this.raf = requestAnimationFrame(this.tick);
    const dt = Math.min(0.05, Math.max(0, (now - (this.lastT || now)) / 1000));
    this.lastT = now;
    for (const id in this.actors) this.step(this.actors[id], dt);
    this.skyStep(now / 1000, false);
    this.throwStep(now);
    this.ai(now);
    if (!this.reduced) {
      this.mx += (this.tmx - this.mx) * 0.05;
      this.my += (this.tmy - this.my) * 0.05;
      if (Math.abs(this.tmx - this.mx) + Math.abs(this.tmy - this.my) > 0.002) {
        this.root.style.setProperty('--mx', this.mx.toFixed(4));
        this.root.style.setProperty('--my', this.my.toFixed(4));
      }
    }
  }

  skyStep(t, snap) {
    const els = this.skyEls;
    for (let j = 0; j < els.length; j++) {
      const el = els[j],
        p = this.skyP[+el.getAttribute('data-sky')];
      if (!p) continue;
      const th = p.ph + (this.reduced ? 0 : t * p.w);
      const sg = p.w < 0 ? -1 : 1;
      const x = p.cx + p.rx * Math.cos(th),
        y = p.cy + p.ry * Math.sin(th);
      const vx = -p.rx * Math.sin(th) * sg,
        vy = p.ry * Math.cos(th) * sg;
      const ang = (Math.atan2(vy, vx) * 180) / Math.PI;
      const c = Math.cos((ang * Math.PI) / 180);
      if (c > 0.12) p.ft = -1;
      else if (c < -0.12) p.ft = 1;
      else if (!p.ft) p.ft = 1;
      if (snap || p.f === undefined) p.f = p.ft;
      else p.f += (p.ft - p.f) * 0.1;
      let rot = p.ft > 0 ? ang - 197 : ang + 17;
      while (rot > 180) rot -= 360;
      while (rot < -180) rot += 360;
      rot = this.clamp(rot, -40, 40);
      if (snap || p.rot === undefined) p.rot = rot;
      else p.rot += (rot - p.rot) * 0.12;
      const depth = 0.8 + 0.2 * Math.sin(th);
      const s = p.s * depth;
      const fx = Math.abs(p.f) < 0.08 ? (p.f < 0 ? -0.08 : 0.08) : p.f;
      el.style.transform =
        'translate3d(' +
        x.toFixed(1) +
        'px,' +
        y.toFixed(1) +
        'px,0) rotate(' +
        p.rot.toFixed(2) +
        'deg) scale(' +
        (s * fx).toFixed(3) +
        ',' +
        s.toFixed(3) +
        ')';
    }
  }

  bez(a, b, c, d, u) {
    const v = 1 - u;
    return {
      x: v * v * v * a.x + 3 * v * v * u * b.x + 3 * v * u * u * c.x + u * u * u * d.x,
      y: v * v * v * a.y + 3 * v * v * u * b.y + 3 * v * u * u * c.y + u * u * u * d.y,
    };
  }

  // 扔出去的纸飞机（第一版的飞法）：先绕一个圈，再飞向天空
  tpos(d, u) {
    const f = d.f,
      P0 = { x: d.x0, y: d.y0 };
    const C = f > 0 ? { x: 1096, y: 150 } : { x: 166, y: 28 };
    const R = 56;
    const B = { x: C.x, y: C.y + R };
    if (u < 0.38) {
      const k = u / 0.38;
      const p = this.bez(
        P0,
        { x: P0.x + f * 50, y: P0.y - 170 },
        { x: B.x - f * 170, y: B.y + 10 },
        B,
        k,
      );
      p.s = 0.68 + 0.27 * k;
      return p;
    }
    if (u < 0.68) {
      const k = (u - 0.38) / 0.3;
      const ph = f > 0 ? Math.PI / 2 - k * Math.PI * 2 : Math.PI / 2 + k * Math.PI * 2;
      return { x: C.x + R * Math.cos(ph), y: C.y + R * Math.sin(ph), s: 0.95 };
    }
    const k = (u - 0.68) / 0.32;
    const E = { x: B.x + f * 760, y: B.y - 420 };
    const p = this.bez(B, { x: B.x + f * 180, y: B.y }, { x: E.x - f * 260, y: E.y + 140 }, E, k);
    p.s = 0.95 + 0.35 * k;
    return p;
  }

  ai(now) {
    const h = this.host;
    if (!h.path.length && now > h.next) {
      if (h.mode === 'desk') {
        h.mode = 'roam';
        h.left = Math.random() < 0.5 ? 1 : 2;
        this.hostRoam();
      } else if (h.mode === 'roam') {
        if (h.left > 0) this.hostRoam();
        else {
          h.mode = 'back';
          h.next = Infinity;
          this.go(h, this.DESK, 1, () => {
            h.face = 1;
            h.pose = 'sit';
            h.yOff = -16;
            h.act = 'type';
            if (h.el) h.el.setAttribute('data-act', 'type');
            h.mode = 'desk';
            h.next = performance.now() + 14000 + Math.random() * 8000;
          });
        }
      }
    }
    for (const a of this.visitors) {
      if (a.leaving) continue;
      if (!a || a.path.length || now < a.next) continue;
      if (Math.random() < 0.2 && !a.speech.textContent) {
        this.say(a, this.pick(this.visLines), 2300);
        a.next = now + 2800;
        continue;
      }
      const p = this.spot(a);
      a.next = Infinity;
      this.go(a, p.x, p.fl, () => {
        const t = performance.now();
        a.next = t + 2500 + Math.random() * 5200;
        if (a.fl === 1 && a.x > 870 && Math.random() < 0.45)
          setTimeout(() => {
            if (!a.path.length && !a.leaving) this.throwFrom(a);
          }, 700);
      });
    }
  }

  hostRoam() {
    const h = this.host;
    h.left -= 1;
    h.next = Infinity;
    const r = Math.random();
    const p = r < 0.3 ? { fl: 1, x: 900 + Math.random() * 140 } : this.spot(h);
    this.go(h, p.x, p.fl, () => {
      h.next = performance.now() + 2600 + Math.random() * 2400;
      if (h.fl === 1 && h.x > 870 && Math.random() < 0.6)
        setTimeout(() => {
          if (!h.path.length) this.throwFrom(h);
        }, 800);
    });
  }

  throwFrom(a) {
    a.face = 1;
    this.apply(a);
    this.setAct(a, 'throw', 460);
    setTimeout(() => this.spawnThrow(a.x + 12, a.y - 46, 1), 200);
  }

  makePlane(kind, index) {
    const plane = document.createElement('div');
    plane.className = 'kd-' + kind;
    plane.dataset[kind] = index;
    const image = document.createElement('img');
    image.src = planeSrc;
    image.alt = '';
    image.width = 418;
    image.height = 272;
    image.decoding = 'async';
    plane.append(image);
    return plane;
  }

  throwStep(now) {
    for (let i = this.throws.length - 1; i >= 0; i--) {
      const d = this.throws[i];
      const u = (now - d.t0) / d.dur;
      if (u >= 1) {
        d.el.remove();
        this.throws.splice(i, 1);
        continue;
      }
      this.positionThrow(d, Math.max(0, u));
    }
  }

  positionThrow(d, u) {
    const p = this.tpos(d, u),
      q = this.tpos(d, Math.min(0.9999, u + 0.004));
    const ang = (Math.atan2(q.y - p.y, q.x - p.x) * 180) / Math.PI;
    const flip = d.f > 0 ? -1 : 1;
    let rot = flip > 0 ? ang - 197 : ang + 17;
    while (rot > 180) rot -= 360;
    while (rot < -180) rot += 360;
    d.el.style.transform =
      'translate3d(' +
      p.x.toFixed(1) +
      'px,' +
      p.y.toFixed(1) +
      'px,0) rotate(' +
      rot.toFixed(2) +
      'deg) scale(' +
      (p.s * flip).toFixed(3) +
      ',' +
      p.s.toFixed(3) +
      ')';
  }

  // 按发射时间排列，满 48 架时回收最早的一架。
  spawnThrow(x, y, f) {
    if (this.reduced) return;
    const oldest = this.throws.length === this.NTHROW ? this.throws.shift() : null;
    const index = oldest ? Number(oldest.el.dataset.throw) : this.nextThrowSlot();
    const el = oldest ? oldest.el : this.makePlane('throw', index);
    const flight = { el, t0: performance.now(), x0: x, y0: y, f, dur: 4800 };
    this.throws.push(flight);
    this.positionThrow(flight, 0);
    if (!oldest) this.q('.kd-throws').append(el);
  }

  nextThrowSlot() {
    const used = new Set(this.throws.map(({ el }) => Number(el.dataset.throw)));
    let index = 0;
    while (used.has(index)) index++;
    return index;
  }

  // ---------- 访客：只由实际人数驱动 ----------
  setOnline(n) {
    const previous = this.online;
    this.online = Number.isFinite(n) ? Math.max(1, Math.round(n)) : null;
    if (previous === this.online) return;
    if (this.online === null) {
      for (const visitor of [...this.visitors]) this.removeVisitor(visitor);
      this.onlinePanel?.remove();
      this.onlinePanel = null;
      this.q('.kd-sky-planes').replaceChildren();
      this.skyEls = [];
      return;
    }

    const inHouse = Math.min(this.online, cap);
    const sky = this.online - inHouse;
    this.reconcile(inHouse - 1, previous === null);
    this.updateSky(Math.min(this.NSKY, sky));

    if (!this.onlinePanel) {
      this.onlinePanel = this.q('#dorm-online').content.firstElementChild.cloneNode(true);
      this.scene.append(this.onlinePanel);
    }
    const counts = [this.online, inHouse, sky];
    this.onlinePanel.querySelectorAll('.kd-num').forEach((el, i) => {
      const value = String(counts[i]);
      if (el.textContent !== value) {
        el.textContent = value;
        el.dataset.k = el.dataset.k === 'a' ? 'b' : 'a';
      }
    });
  }

  reconcile(want, initial) {
    const live = this.visitors.filter((a) => !a.leaving);
    for (let i = live.length; i < want && this.visitors.length < cap - 1; i++) {
      this.addVisitor(!initial, initial ? 1.25 + i * 0.09 : 0);
    }
    while (live.length > want) {
      const [actor] = live.splice(Math.floor(Math.random() * live.length), 1);
      actor.leaving = true;
      actor.next = Infinity;
      this.go(actor, this.DOOR, 0, () => {
        this.openDoor();
        actor.el.setAttribute('data-leaving', '');
        setTimeout(() => this.removeVisitor(actor), 520);
      });
    }
  }

  addVisitor(entering, delay) {
    const point = entering ? { x: this.DOOR, fl: 0 } : this.spot(null);
    const actor = this.mkActor('v' + this.visitorId++, point.x, point.fl);
    const el = this.q('#dorm-visitor').content.firstElementChild.cloneNode(true);
    el.dataset.pid = actor.id;
    el.style.setProperty('--hair', this.pick(this.hairs));
    el.style.setProperty('--shirt', this.pick(this.shirts));
    el.style.setProperty('--bd', (Math.random() * 4).toFixed(2) + 's');
    el.style.setProperty('--ed', delay.toFixed(2) + 's');
    el.querySelector('.kd-fig').dataset.hs = this.pick(['a', 'b', 'c', 'd']);
    if (entering) {
      actor.face = 1;
      actor.next = performance.now() + 900;
      this.openDoor();
    } else {
      actor.next = performance.now() + 1500 + Math.random() * 5000;
    }
    this.bindActor(actor, el);
    this.visitors.push(actor);
    this.q('.kd-visitors').append(el);
  }

  removeVisitor(actor) {
    const i = this.visitors.indexOf(actor);
    if (i < 0) return;
    clearTimeout(actor.sayT);
    clearTimeout(actor.actT);
    actor.el.remove();
    this.visitors.splice(i, 1);
    delete this.actors[actor.id];
    if (this.online !== null) this.reconcile(Math.min(this.online, cap) - 1, false);
  }

  updateSky(count) {
    const layer = this.q('.kd-sky-planes');
    const lanes = [
      { cx: 1015, cy: 200, rx: 132, ry: 46, d: 1 },
      { cx: 236, cy: 58, rx: 150, ry: 34, d: -1 },
      { cx: 1010, cy: 102, rx: 160, ry: 28, d: -1 },
    ];
    const rnd = (i, k) => {
      const x = Math.sin(i * 127.1 + k * 311.7) * 43758.5453;
      return x - Math.floor(x);
    };
    while (this.skyEls.length > count) this.skyEls.pop().remove();
    for (let i = this.skyEls.length; i < count; i++) {
      const lane = lanes[i % 3],
        k = Math.floor(i / 3);
      const p = {
        cx: lane.cx + (rnd(i, 11) - 0.5) * 30,
        cy: lane.cy + (rnd(i, 12) - 0.5) * 22,
        rx: lane.rx * (0.78 + rnd(i, 13) * 0.36),
        ry: lane.ry * (0.7 + rnd(i, 14) * 0.6),
        w: lane.d * (0.3 + rnd(i, 15) * 0.16),
        ph: k * 0.83 + (i % 3) * 1.7,
        s: 0.78 + rnd(i, 16) * 0.3,
      };
      this.skyP[i] = p;
      const el = this.makePlane('sky', i);
      el.style.opacity = (0.72 + p.s * 0.25).toFixed(2);
      this.skyEls.push(el);
      layer.append(el);
    }
    this.skyStep(performance.now() / 1000, true);
  }

  // ---------- 你的小人 ----------
  resetIdle() {
    clearTimeout(this.hintT);
    this.hideHint();
    this.armIdle();
  }

  armIdle() {
    clearTimeout(this.idleT);
    this.idleT = setTimeout(() => this.idleFire(), idleSeconds * 1000);
  }

  idleFire() {
    const a = this.you,
      L = this.idleLast;
    let k = Math.random() < 0.5 ? 'jump' : 'say';
    if (L.length >= 2 && L[L.length - 1] === k && L[L.length - 2] === k)
      k = k === 'jump' ? 'say' : 'jump';
    if (this.reduced || a.path.length) k = 'say';
    if (k === 'jump') this.setAct(a, 'jump', 820);
    else {
      this.hint = true;
      this.say(a, '点地板，我就走过去', 4000);
    }
    L.push(k);
    if (L.length > 2) L.shift();
    this.armIdle();
  }

  hideHint() {
    if (this.hint) {
      this.hint = false;
      this.you.speech.textContent = '';
    }
  }

  say(actor, text, ms) {
    actor.speech.textContent = text;
    clearTimeout(actor.sayT);
    actor.sayT = setTimeout(() => {
      actor.speech.textContent = '';
    }, ms);
  }

  walkYou(x, fl) {
    x = this.clamp(x, this.RANGE[fl][0], this.RANGE[fl][1]);
    this.go(this.you, x, fl);
    const mark = this.q('[data-mark]');
    mark.style.transform = 'translate3d(' + x.toFixed(1) + 'px,' + this.FY[fl] + 'px,0)';
    mark.dataset.k = mark.dataset.k === 'a' ? 'b' : 'a';
  }

  floorMove(fl, event) {
    const ghost = this.q('[data-ghost]');
    const x = this.clamp(this.toStage(event).x, this.RANGE[fl][0], this.RANGE[fl][1]);
    ghost.style.transform = 'translate3d(' + x.toFixed(1) + 'px,' + this.FY[fl] + 'px,0)';
    ghost.setAttribute('data-on', '');
  }

  poke() {
    const h = this.host;
    const text = this.hostLines[this.hostI % this.hostLines.length];
    this.hostI += 1;
    if (h.pose !== 'sit' && !h.path.length) {
      h.face = this.you.x > h.x ? 1 : -1;
      this.apply(h);
    }
    if (!this.reduced) this.setAct(h, 'land', 520);
    this.say(h, text, 3200);
  }

  wave() {
    const a = this.you;
    if (!a.path.length) {
      a.face = this.host.x > a.x ? 1 : -1;
      this.apply(a);
    }
    if (!this.reduced) this.setAct(a, 'wave', 1150);
    this.say(a, '你好～', 2000);
    clearTimeout(this.replyT);
    this.replyT = setTimeout(() => this.hostReply(), 500);
  }

  // 站长回应：转向访客（坐着就回头看），挥挥手，说一句；坐着打字的会接着打
  hostReply() {
    const h = this.host;
    const side = this.you.x >= h.x ? 1 : -1;
    clearTimeout(h.lookT);
    h.el.toggleAttribute('data-look', h.pose === 'sit' && side !== h.face);
    h.lookT = setTimeout(() => h.el.removeAttribute('data-look'), 1500);
    if (h.pose !== 'sit' && !h.path.length) {
      h.face = side;
      this.apply(h);
    }
    // 挥手时先别起身走开
    if (h.next !== Infinity) h.next = Math.max(h.next, performance.now() + 1800);
    if (!this.reduced) this.setAct(h, 'wave', 1150);
    this.say(h, this.hostReplies[this.replyI % this.hostReplies.length], 2600);
    this.replyI += 1;
  }

  syncSit() {
    const sitting = this.you.pose === 'sit';
    this.sitButton.setAttribute('aria-pressed', String(sitting));
    this.sitButton.querySelector('span').textContent = sitting ? '站起来' : '坐下';
  }

  sitToggle() {
    const a = this.you;
    if (a.pose === 'sit') {
      this.stand(a);
      this.apply(a);
      return;
    }
    if (a.path.length) {
      if (a.path[0].stair) return;
      a.path = [];
      a.done = null;
    }
    if (a.fl === 0 && a.x > 478 && a.x < 604) a.yOff = -38;
    else if (a.fl === 1 && Math.abs(a.x - this.DESK) < 18 && this.host.mode !== 'desk')
      a.yOff = -16;
    else a.yOff = 0;
    a.pose = 'sit';
    this.apply(a);
    this.syncSit();
  }

  jump() {
    if (this.you.pose === 'sit') this.stand(this.you);
    if (!this.reduced) this.setAct(this.you, 'jump', 820);
  }

  throwPlane() {
    const a = this.you;
    if (this.reduced) {
      this.say(a, '飞走啦～', 1600);
      return;
    }
    if (!a.path.length) this.apply(a);
    this.setAct(a, 'throw', 460);
    // 先挥手，200 毫秒后纸飞机才离手（和站长、访客扔的时候一样）
    setTimeout(() => {
      const y = a.y + (a.pose === 'sit' ? a.yOff : 0) - 46;
      this.spawnThrow(a.x + a.face * 12, y, a.face);
    }, 200);
  }

  // ---------- 展品卡片 ----------
  positionCard() {
    const { sc, tx, ty, W } = this.lay;
    const { x } = this.exhibits[this.cardId];
    const cw = W < 720 ? 236 : 260;
    const right = tx + (x - 36) * sc - 8;
    const left = Math.round(this.clamp(right - cw, 10, W - cw - 10));
    const top = Math.round(ty + 466 * sc);
    const arrow = Math.round(this.clamp(ty + 503 * sc - top, 26, 80));
    this.card.style.left = left + 'px';
    this.card.style.top = top + 'px';
    this.card.style.setProperty('--ay', arrow + 'px');
  }

  toggleCard(id, keyboard) {
    if (this.cardId === id) {
      this.closeCard(keyboard);
      return;
    }
    this.closeCard();
    this.cardId = id;

    const exhibit = this.exhibits[id];
    const trigger = this.q('[data-ex="' + id + '"]');
    trigger.setAttribute('aria-expanded', 'true');
    const icon = trigger.querySelector('.kd-ex-float > *').cloneNode(true);
    icon.setAttribute('width', '44');
    icon.setAttribute('height', '44');
    if (icon instanceof HTMLImageElement) icon.loading = 'lazy';
    this.card.querySelector('.kd-card-icon').replaceChildren(icon);
    this.card.querySelector('strong').textContent = exhibit.details.textContent;
    this.card.querySelector('p').textContent = exhibit.details.nextElementSibling.textContent;
    const link = this.card.querySelector('.kd-card-go');
    link.setAttribute('href', exhibit.href);
    this.card.hidden = false;
    this.positionCard();
    if (keyboard) link.focus();

    const a = this.you;
    const tx = exhibit.x - 46;
    if (!(a.fl === 0 && Math.abs(a.x - tx) < 30)) {
      this.go(a, tx, 0, () => {
        a.face = 1;
        this.apply(a);
      });
    }
  }

  closeCard(restoreFocus = false) {
    if (!this.cardId) return;
    const trigger = this.q('[data-ex="' + this.cardId + '"]');
    trigger.setAttribute('aria-expanded', 'false');
    this.card.hidden = true;
    this.cardId = '';
    if (restoreFocus) trigger.focus();
  }
}

const dorm = new Dorm(document.querySelector('.kd'));
dorm.mount();

export function setOnline(n) {
  dorm.setOnline(n);
}

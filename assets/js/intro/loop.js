// 纸飞机绕圈：纸飞机俯冲绕头像大半圈，拖一条航迹带；环合上、收紧、炸开，头像从环心弹出
const SKY = '#2b7bdd';
const NOSE = 197; // 飞机图片里机头的朝向（屏幕坐标，度）
const RAD = Math.PI / 180;

const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const smooth = (k) => {
  k = clamp(k, 0, 1);
  return k * k * (3 - 2 * k);
};
const wrap180 = (d) => {
  d %= 360;
  if (d > 180) d -= 360;
  if (d <= -180) d += 360;
  return d;
};

function cubic(p0, c1, c2, p3) {
  return {
    est:
      (Math.hypot(p3[0] - p0[0], p3[1] - p0[1]) +
        Math.hypot(c1[0] - p0[0], c1[1] - p0[1]) +
        Math.hypot(c2[0] - c1[0], c2[1] - c1[1]) +
        Math.hypot(p3[0] - c2[0], p3[1] - c2[1])) /
      2,
    at(t) {
      const u = 1 - t,
        a = u * u * u,
        b = 3 * u * u * t,
        c = 3 * u * t * t,
        d = t * t * t;
      return [
        a * p0[0] + b * c1[0] + c * c2[0] + d * p3[0],
        a * p0[1] + b * c1[1] + c * c2[1] + d * p3[1],
      ];
    },
  };
}

// 屏幕上顺时针：角度从 a0 增到 a1（度）
function arc(cx, cy, r, a0, a1) {
  return {
    est: Math.abs(a1 - a0) * RAD * r,
    at(t) {
      const a = (a0 + (a1 - a0) * t) * RAD;
      return [cx + r * Math.cos(a), cy + r * Math.sin(a)];
    },
  };
}

// 段与段首尾相接的路径，按 1px 弧长重新取样，带连续（不回绕）的切线角
function buildPath(pieces) {
  const raw = [],
    ends = [];
  pieces.forEach((pc) => {
    const n = Math.max(16, Math.ceil(pc.est * 2));
    for (let i = raw.length ? 1 : 0; i <= n; i++) raw.push(pc.at(i / n));
    ends.push(raw.length - 1);
  });
  const cum = [0];
  for (let i = 1; i < raw.length; i++)
    cum.push(cum[i - 1] + Math.hypot(raw[i][0] - raw[i - 1][0], raw[i][1] - raw[i - 1][1]));
  const S = cum[cum.length - 1],
    n = Math.max(2, Math.ceil(S));
  const X = new Float32Array(n + 1),
    Y = new Float32Array(n + 1),
    H = new Float32Array(n + 1);
  let j = 0;
  for (let k = 0; k <= n; k++) {
    const s = (k / n) * S;
    while (j < cum.length - 2 && cum[j + 1] < s) j++;
    const f = cum[j + 1] > cum[j] ? (s - cum[j]) / (cum[j + 1] - cum[j]) : 0;
    X[k] = raw[j][0] + (raw[j + 1][0] - raw[j][0]) * f;
    Y[k] = raw[j][1] + (raw[j + 1][1] - raw[j][1]) * f;
  }
  let prev = 0;
  for (let k = 0; k <= n; k++) {
    const a = Math.max(0, k - 3),
      b = Math.min(n, k + 3);
    let h = Math.atan2(Y[b] - Y[a], X[b] - X[a]) / RAD;
    if (k) h = prev + wrap180(h - prev);
    H[k] = prev = h;
  }
  const step = S / n;
  return {
    S: S,
    ends: ends.map((i) => cum[i]),
    at(s) {
      const x = clamp(s / step, 0, n),
        i = Math.min(n - 1, Math.floor(x)),
        f = x - i;
      return {
        x: X[i] + (X[i + 1] - X[i]) * f,
        y: Y[i] + (Y[i + 1] - Y[i]) * f,
        h: H[i] + (H[i + 1] - H[i]) * f,
      };
    },
  };
}

// 分段三次 Hermite：给几个 (时刻, 路程, 速度)，得到 路程(时刻)
function profile(knots) {
  const last = knots[knots.length - 1];
  return (t) => {
    if (t <= knots[0].t) return knots[0].s;
    if (t >= last.t) return last.s;
    let i = 0;
    while (knots[i + 1].t < t) i++;
    const a = knots[i],
      b = knots[i + 1],
      h = b.t - a.t,
      x = (t - a.t) / h,
      x2 = x * x,
      x3 = x2 * x;
    return (
      (2 * x3 - 3 * x2 + 1) * a.s +
      (x3 - 2 * x2 + x) * h * a.v +
      (-2 * x3 + 3 * x2) * b.s +
      (x3 - x2) * h * b.v
    );
  };
}

// 先接近（速度 v0 → vL），再以 vL 匀速绕圈，用时合计 D，解出 vL
function loopSpeed(sA, sB, v0, D) {
  let lo = 0.05,
    hi = 40;
  for (let i = 0; i < 40; i++) {
    const v = (lo + hi) / 2;
    if ((2 * sA) / (v0 + v) + sB / v > D) lo = v;
    else hi = v;
  }
  return (lo + hi) / 2;
}

// 航迹带：头粗尾细、尾部透明。透明度沿路程变化用以环心为圆心的锥形渐变来画，整条带一次填充，没有接缝
function drawBand(g, path, s0, s1, len, cx, cy, width, rgb, pow, amax = 1) {
  if (s1 - s0 < 1) return;
  const n = Math.max(2, Math.ceil((s1 - s0) / 3));
  const L = [],
    Rt = [],
    stops = [];
  let a0 = 0,
    prev = 0,
    maxRel = 0;
  for (let i = 0; i <= n; i++) {
    const s = s0 + ((s1 - s0) * i) / n,
      p = path.at(s),
      q = clamp(1 - (s1 - s) / len, 0, 1),
      w = (width / 2) * Math.pow(q, 0.85),
      nx = -Math.sin(p.h * RAD),
      ny = Math.cos(p.h * RAD);
    L.push([p.x + nx * w, p.y + ny * w]);
    Rt.push([p.x - nx * w, p.y - ny * w]);
    let a = Math.atan2(p.y - cy, p.x - cx);
    if (!i) a0 = prev = a;
    else {
      a = prev + Math.atan2(Math.sin(a - prev), Math.cos(a - prev));
      prev = a;
    }
    maxRel = Math.max(maxRel, a - a0);
    if (i % 4 === 0 || i === n) stops.push([Math.min(maxRel / (2 * Math.PI), 0.999), q]);
  }
  const head = path.at(s1);
  g.beginPath();
  g.moveTo(L[0][0], L[0][1]);
  for (let i = 1; i <= n; i++) g.lineTo(L[i][0], L[i][1]);
  g.arc(head.x, head.y, width / 2, (head.h - 90) * RAD, (head.h + 90) * RAD);
  for (let i = n; i >= 0; i--) g.lineTo(Rt[i][0], Rt[i][1]);
  g.closePath();
  if (g.createConicGradient) {
    const gr = g.createConicGradient(a0, cx, cy);
    let last = -1;
    stops.forEach(([o, q]) => {
      o = Math.max(o, last);
      last = o;
      gr.addColorStop(o, 'rgba(' + rgb + ',' + (amax * Math.pow(q, pow)).toFixed(3) + ')');
    });
    gr.addColorStop(1, 'rgba(' + rgb + ',0)');
    g.fillStyle = gr;
  } else g.fillStyle = 'rgba(' + rgb + ',' + 0.7 * amax + ')';
  g.fill();
}

export default function play(ctx) {
  const home = ctx.home,
    paged = ctx.mode === 'paged',
    { cx, cy, size, W, H } = ctx;
  const start = performance.now();
  let R = clamp(size * 0.9, 110, 170);
  if (!paged) R = Math.min(R, Math.min(W, H) * 0.36);
  const r1 = size / 2 + 13;
  const bw = clamp(W * 0.0085, 9, 14); // 航迹带头部宽度

  // 关键时刻（ms）：T0 起飞，Tt 过正上方（环出现），之后 85ms 合上、100ms 收紧，收紧到位即 pop
  // ctx.hold：飞机被别的开场停在航线半路（{ l: 航线上的路程, u }），从那里直接起飞
  const hold = paged ? ctx.hold : null;
  const T0 = !paged || hold ? 0 : ctx.flip ? 290 : 80;
  const Tt = !paged ? 375 : hold ? 330 : ctx.flip ? 625 : 335;
  const TAIL = 300;
  const tClose = Tt + 85,
    pop = tClose + 100;
  const ringFrom = paged ? 90 : 0; // 环上已经被飞机走过的那段从哪个角度开始
  let path = null,
    sAt = null,
    Tl = 0, // 飞机落定（窄屏：飞出去）的时刻
    end = pop + 520;
  let raf = 0,
    dead = false,
    cv = null,
    g = null,
    dpr = 1,
    box = null;

  /* ---------- 宽屏：接管真飞机 ---------- */
  const plane = paged ? home.q('[data-plane]') : null;
  const ownPP = Object.prototype.hasOwnProperty.call(home, 'placePlane');
  const orig = home.placePlane;
  let taken = false,
    st = null; // 接管那一刻记下的东西

  const restore = () => {
    if (!taken) return;
    taken = false;
    if (ownPP) home.placePlane = orig;
    else delete home.placePlane;
    home.lastL = -1;
  };

  // 翻页时飞机沿航线的路程（翻页从开场被调用的那一刻起 900ms，go() 稍后才建 anim，先按同样的算法预估）
  const uFrom = home.u;
  const routeL = (t) => {
    const a = home.anim;
    if (a)
      return home.lenAt(
        a.uFrom + (a.uTo - a.uFrom) * home.ease(clamp((t - (a.t0 - start)) / a.dur, 0, 1)),
      );
    return home.lenAt(uFrom + (1 - uFrom) * home.ease(clamp(t / 900, 0, 1)));
  };

  // t0：起飞时刻；按当时飞机在航线上的位置和速度建特技路径和时间曲线。
  // 开场一开始先预估一遍定下落定时刻 Tl（end 要当场给出），真正接管时按实际位置重建、沿用这个 Tl
  const setup = (t0) => {
    const ph = home.ph,
      L = home.L,
      l1 = home.lenAt(1);
    const chord = (l) => {
      const a = home.calc.getPointAtLength(Math.max(0, l - 6)),
        b = home.calc.getPointAtLength(Math.min(L, l + 6));
      return Math.atan2(b.y - a.y, b.x - a.x) / RAD;
    };
    let l0 = l1,
      v0 = 0,
      u = 1;
    if (hold) {
      l0 = hold.l;
      u = hold.u;
    } else if (ctx.flip) {
      l0 = routeL(t0);
      v0 = Math.max(0, (routeL(t0 + 8) - routeL(t0 - 8)) / 16);
      u = home.anim ? home.u : uFrom + (1 - uFrom) * home.ease(clamp(t0 / 900, 0, 1));
    }
    const p0 = home.calc.getPointAtLength(l0),
      pe = home.calc.getPointAtLength(l1);
    const P0 = [p0.x, p0.y - ph],
      PE = [pe.x, pe.y - ph];
    const h0 = chord(l0),
      he = chord(l1);
    const d0 = [Math.cos(h0 * RAD), Math.sin(h0 * RAD)],
      de = [Math.cos(he * RAD), Math.sin(he * RAD)];
    const B = [cx, cy + R],
      T = [cx, cy - R];
    const dA = Math.hypot(B[0] - P0[0], B[1] - P0[1]),
      dC = Math.hypot(PE[0] - T[0], PE[1] - T[1]);
    const hC = Math.max(R * 1.6, dC * 0.85);
    const pieces = [
      cubic(P0, [P0[0] + d0[0] * dA * 0.34, P0[1] + d0[1] * dA * 0.34], [B[0] + dA * 0.5, B[1]], B),
      arc(cx, cy, R, 90, 270),
      cubic(T, [T[0] + hC, T[1]], [PE[0] - de[0] * hC, PE[1] - de[1] * hC], PE),
    ];
    path = buildPath(pieces);
    const [sA, sAB] = path.ends;
    const sB = sAB - sA,
      sC = path.S - sAB;
    const vL = loopSpeed(sA, sB, v0, Math.max(120, Tt - t0));
    const Tb = Tt - sB / vL;
    if (!Tl) {
      let dur = clamp((2 * sC) / vL, 300, 620);
      dur = Math.min(dur, (2.8 * sC) / vL);
      // 翻页 900ms 结束前不能交还，否则原函数会把飞机放回航线半路
      if (ctx.flip) dur = Math.max(dur, 940 - Tt);
      Tl = Tt + dur;
    }
    sAt = profile([
      { t: t0, s: 0, v: v0 },
      { t: Tb, s: sA, v: vL },
      { t: Tt, s: sAB, v: vL },
      { t: Tl, s: path.S, v: 0 },
    ]);
    // 接管那一刻飞机画出来的样子：原函数的角度带平滑和夹角，可能还是左右镜像的
    const f0 = home.flip || 1;
    const fx0 = Math.abs(f0) < 0.08 ? (f0 < 0 ? -0.08 : 0.08) : f0;
    const vis0 =
      (home.rot || 0) + Math.atan2(Math.sin(NOSE * RAD), fx0 * Math.cos(NOSE * RAD)) / RAD;
    const k = clamp(u, 0, 1),
      sm = k * k * (3 - 2 * k);
    st = {
      t0: t0,
      fx0: fx0,
      off0: wrap180(vis0 - path.at(0).h),
      sc0: ctx.flip || hold ? 1 - 0.48 * sm : 0.52,
      l0: l0,
      l1: l1,
      L: L,
      sF: sAB + sC * 0.55,
      rotEnd: clamp(wrap180(he - NOSE), -78, 38),
      ph: ph,
    };
  };

  const mine = function () {
    const t = performance.now() - start;
    if (dead) return orig.call(home);
    if (!st) {
      if (t < T0) return orig.call(home);
      setup(t);
      makeCanvas();
    }
    // 中途窗口变了：航线重算过，特技路径作废，直接交还
    if (home.L !== st.L || home.mode !== 'paged') {
      restore();
      path = sAt = null;
      return orig.call(home);
    }
    if (t >= Tl) {
      home.rot = st.rotEnd;
      home.flip = home.flipT = 1;
      restore();
      return orig.call(home);
    }
    const s = sAt(t),
      p = path.at(s),
      dt = t - st.t0;
    // 接管后 180ms 内把镜像翻回来（一个横滚），把和切线的角度差抹掉
    const m = st.fx0 + (1 - st.fx0) * smooth(dt / 180);
    const fx = Math.abs(m) < 0.08 ? (m < 0 ? -0.08 : 0.08) : m;
    const phi = Math.atan2(Math.sin(NOSE * RAD), fx * Math.cos(NOSE * RAD)) / RAD;
    const ang = p.h + st.off0 * (1 - smooth(dt / 160));
    const sc = st.sc0 + (0.52 - st.sc0) * smooth(dt / (Tt - st.t0 + 160));
    const w = home.pw || plane.offsetWidth,
      hh = (w * 272) / 418;
    plane.style.transform =
      'translate3d(' +
      (p.x - w / 2).toFixed(1) +
      'px,' +
      (p.y + st.ph - hh / 2).toFixed(1) +
      'px,0) rotate(' +
      wrap180(ang - phi).toFixed(2) +
      'deg) scale(' +
      (sc * fx).toFixed(3) +
      ',' +
      sc.toFixed(3) +
      ')';
    // 已飞航线停在飞机离开的地方，落向停靠点的最后一段再补齐
    const fl = st.l0 + (st.l1 - st.l0) * smooth((s - st.sF) / (path.S - st.sF));
    const off = Math.max(0, home.L - fl).toFixed(1);
    home.flown.forEach((pth) => {
      pth.style.strokeDashoffset = off;
    });
    return true;
  };

  /* ---------- 窄屏：自己放一架 ---------- */
  let img = null;
  if (!paged) {
    img = document.createElement('img');
    img.src = 'assets/img/kd/plane.webp';
    img.alt = '';
    img.style.cssText =
      'position:absolute;left:0;top:0;width:64px;height:auto;opacity:0;will-change:transform,opacity';
    ctx.layer.appendChild(img);
    // 右上方飞进来，接到圆的最右点（朝下），顺时针一整圈，再从右边出去
    const E = [cx + R, cy];
    // 起点放在最右点的右上方、贴着页边，进场那段只轻轻一弯就接上圆，不走 S 形
    const P0 = [Math.min(W + 40, E[0] + R * 0.7), cy - R * 2];
    const X = [W + 70, cy + R * 1.5];
    const dIn = Math.hypot(E[0] - P0[0], E[1] - P0[1]),
      dOut = Math.hypot(X[0] - E[0], X[1] - E[1]);
    path = buildPath([
      cubic(
        P0,
        [P0[0] + (E[0] - P0[0]) * 0.35, P0[1] + (E[1] - P0[1]) * 0.35],
        [E[0], E[1] - dIn * 0.3],
        E,
      ),
      arc(cx, cy, R, 0, 360),
      cubic(E, [E[0], E[1] + dOut * 0.4], [X[0] - dOut * 0.45, X[1] - dOut * 0.1], X),
    ]);
    const sTop = path.ends[0] + 0.75 * (path.ends[1] - path.ends[0]);
    const vIn = 1.8,
      vL = Math.max(vIn, (2 * sTop) / Tt - vIn),
      rest = path.S - sTop;
    Tl = Tt + (2 * rest) / (vL + vL * 0.7);
    sAt = profile([
      { t: 0, s: 0, v: vIn },
      { t: Tt, s: sTop, v: vL },
      { t: Tl, s: path.S, v: vL * 0.7 },
    ]);
  }

  /* ---------- 画布：航迹带、环、波纹 ---------- */
  function makeCanvas() {
    if (cv) return;
    const rr = Math.max(R, r1 * 1.95) + 6;
    let x0 = cx - rr,
      x1 = cx + rr,
      y0 = cy - rr,
      y1 = cy + rr;
    for (let s = 0; path && s <= path.S; s += 4) {
      const p = path.at(s);
      x0 = Math.min(x0, p.x - bw * 1.3 - 2);
      x1 = Math.max(x1, p.x + bw * 1.3 + 2);
      y0 = Math.min(y0, p.y - bw * 1.3 - 2);
      y1 = Math.max(y1, p.y + bw * 1.3 + 2);
    }
    x0 = Math.floor(Math.max(0, x0));
    y0 = Math.floor(Math.max(0, y0));
    x1 = Math.ceil(Math.min(W, x1));
    y1 = Math.ceil(Math.min(H, y1));
    if (x1 <= x0 || y1 <= y0) return;
    box = { x: x0, y: y0, w: x1 - x0, h: y1 - y0 };
    dpr = Math.min(2, window.devicePixelRatio || 1);
    cv = document.createElement('canvas');
    cv.width = Math.round(box.w * dpr);
    cv.height = Math.round(box.h * dpr);
    cv.style.cssText =
      'position:absolute;left:' +
      box.x +
      'px;top:' +
      box.y +
      'px;width:' +
      box.w +
      'px;height:' +
      box.h +
      'px';
    ctx.back.appendChild(cv);
    g = cv.getContext('2d');
  }
  if (!paged) makeCanvas();

  // 炸开时飞散的 6 枚「+」和 6 个小圆点：DOM，WAAPI 播。方向均匀分开再加一点随机，免得挤在一边
  const burst = () => {
    const rnd = (a, b) => a + Math.random() * (b - a);
    const turn = rnd(0, 60);
    const fly = (el, deg, d0, dist, spin, dur) => {
      ctx.back.appendChild(el);
      const a = deg * RAD,
        c = Math.cos(a),
        sn = Math.sin(a);
      el.animate(
        [
          {
            transform:
              'translate(' +
              (cx + c * d0) +
              'px,' +
              (cy + sn * d0) +
              'px) rotate(0deg) scale(1.15)',
            opacity: 1,
          },
          { opacity: 1, offset: 0.45 },
          {
            transform:
              'translate(' +
              (cx + c * (d0 + dist)) +
              'px,' +
              (cy + sn * (d0 + dist)) +
              'px) rotate(' +
              spin +
              'deg) scale(0.85)',
            opacity: 0,
          },
        ],
        { duration: dur, easing: 'cubic-bezier(0.16, 1, 0.3, 1)', fill: 'both' },
      );
    };
    for (let i = 0; i < 6; i++) {
      const el = document.createElement('span'),
        fs = Math.round(rnd(22, 30));
      el.textContent = '+';
      el.style.cssText =
        'position:absolute;left:0;top:0;width:32px;height:32px;margin:-16px 0 0 -16px;' +
        'display:flex;align-items:center;justify-content:center;font:700 ' +
        fs +
        'px/1 var(--mono, ui-monospace, monospace);color:' +
        (i === 2 ? '#f29f3d' : SKY) +
        ';opacity:0';
      fly(el, turn + i * 60 + rnd(-14, 14), r1, rnd(90, 160), rnd(40, 110) * (i % 2 ? -1 : 1), 460);
    }
    for (let i = 0; i < 6; i++) {
      const el = document.createElement('span'),
        d = rnd(4, 6).toFixed(1);
      el.style.cssText =
        'position:absolute;left:0;top:0;border-radius:50%;width:' +
        d +
        'px;height:' +
        d +
        'px;margin:' +
        -d / 2 +
        'px 0 0 ' +
        -d / 2 +
        'px;background:' +
        (i === 1 || i === 4 ? '#f29f3d' : SKY) +
        ';opacity:0';
      fly(el, turn + 30 + i * 60 + rnd(-14, 14), r1, rnd(120, 200), 0, 500);
    }
  };
  let burstDone = false;

  const draw = (t) => {
    if (!g) return;
    g.setTransform(dpr, 0, 0, dpr, -box.x * dpr, -box.y * dpr);
    g.clearRect(box.x, box.y, box.w, box.h);
    // 航迹带
    if (path && sAt && t >= T0) {
      const len = path.S * 0.35,
        s1 = sAt(t);
      let s0 = Math.max(0, s1 - len),
        fade = 1;
      // 尾巴在落定前 TAIL ms 就开始追，落定后 150ms 内收完，免得钩形航迹和细蓝线叠着留太久
      if (t > Tl - TAIL) {
        const c0 = Math.max(0, sAt(Tl - TAIL) - len),
          k = clamp((t - Tl + TAIL) / (TAIL + 150), 0, 1);
        s0 = Math.max(s0, c0 + (path.S - c0) * smooth(k));
        const kf = clamp((t - Tl) / 150, 0, 1);
        fade = 1 - kf * kf;
      }
      if (fade > 0 && s1 - s0 > 1) {
        g.globalAlpha = fade;
        drawBand(g, path, s0, s1, len, cx, cy, bw * 2.4, '43,123,221', 1.1, 0.16);
        drawBand(g, path, s0, s1, len, cx, cy, bw, '43,123,221', 1.1);
        const lc = len * 0.45;
        drawBand(
          g,
          path,
          Math.max(s0, s1 - lc),
          s1,
          lc,
          cx,
          cy,
          bw * 0.24,
          '246,250,255',
          1.5,
          0.9,
        );
        g.globalAlpha = 1;
      }
    }
    // 环：过正上方时出现，补完剩下的圈，加速收紧
    g.lineCap = 'round';
    if (t >= Tt && t < pop) {
      const kc = clamp((t - Tt) / 85, 0, 1),
        ks = clamp((t - tClose) / 100, 0, 1);
      const a1 = 270 + (ringFrom + 360 - 270) * (1 - Math.pow(1 - kc, 2));
      const r = R + (r1 - R) * ks * ks;
      g.strokeStyle = SKY;
      g.lineWidth = 3;
      g.beginPath();
      g.arc(cx, cy, r, ringFrom * RAD, a1 * RAD);
      g.stroke();
    }
    // 炸开：两圈波纹，第一圈起手 7px、很快变细，算是「一闪」
    if (t >= pop) {
      [
        [0, 2, 1, 5],
        [70, 1.2, 0.8, 0],
      ].forEach(([delay, lw, al, flash]) => {
        const k = clamp((t - pop - delay) / 420, 0, 1);
        if (t < pop + delay || k >= 1) return;
        const e = 1 - Math.pow(1 - k, 3);
        g.strokeStyle = 'rgba(43,123,221,' + (al * (1 - k)).toFixed(3) + ')';
        g.lineWidth = lw * (1 - 0.5 * k) + flash * Math.pow(1 - clamp(k / 0.22, 0, 1), 2);
        g.beginPath();
        g.arc(cx, cy, r1 * (1 + 0.9 * e), 0, Math.PI * 2);
        g.stroke();
      });
    }
  };

  const flyImg = (t) => {
    if (!img || !path) return;
    const s = sAt(t),
      p = path.at(s);
    const w = 64,
      hh = (w * 272) / 418;
    const fin = smooth(t / 120),
      fout = 1 - smooth((s - (path.S - 140)) / 140);
    img.style.opacity = (fin * fout).toFixed(3);
    img.style.transform =
      'translate3d(' +
      (p.x - w / 2).toFixed(1) +
      'px,' +
      (p.y - hh / 2).toFixed(1) +
      'px,0) rotate(' +
      wrap180(p.h - NOSE).toFixed(2) +
      'deg)';
  };

  const loop = () => {
    raf = 0;
    if (dead) return;
    const t = performance.now() - start;
    if (paged && t < Tl + 40) home.kick();
    if (!burstDone && t >= pop) {
      burstDone = true;
      burst();
    }
    flyImg(t);
    draw(t);
    if (t < end) raf = requestAnimationFrame(loop);
  };

  if (paged && plane && home.calc && home.pathReady) {
    setup(T0);
    st = path = sAt = null;
    taken = true;
    home.placePlane = mine;
    home.kick();
  } else if (paged) makeCanvas();
  // 没有航线可接管时 Tl 为 0，只播环和炸开
  end = Math.max(end, Tl + 170);
  raf = requestAnimationFrame(loop);

  return {
    pop: pop,
    end: Math.round(end + 40),
    cancel() {
      dead = true;
      cancelAnimationFrame(raf);
      restore();
      home.kick();
    },
  };
}

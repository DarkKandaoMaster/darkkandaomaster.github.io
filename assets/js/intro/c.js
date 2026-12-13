// 方案 c：角色切入（cut-in）。一条斜带从右向左横贯整屏，带里是站长头像的眼神特写，
// 停一拍后合成一道亮线、收向头像位置，头像从那个点弹出来。

const SRC = new URL('../../img/kd/cutin.webp', import.meta.url).href;
const img = new Image();
img.decoding = 'async';
img.src = SRC;
let ready = false;
const decoded = img.decode().then(
  () => {
    ready = true;
  },
  () => {},
);
// 直接打开 #hello 时模块一到就会被调用，图片和模块是一起开始取的，多半还没解码完；
// 在这里等一小会儿，等不到就算了（play 会跳过），不至于把整页拖住
await Promise.race([decoded, new Promise((r) => setTimeout(r, 500))]);

const SKY = '#2b7bdd';
const TILT = (-4 * Math.PI) / 180;

const box = (css) => {
  const el = document.createElement('div');
  el.style.cssText = 'position:absolute;' + css;
  return el;
};

export default function play(ctx) {
  if (!ready) return { pop: 0, end: 0 };
  const { W, H, cx, cy, size } = ctx;
  const free = ctx.mode === 'free';
  // 翻页时等页面基本到位再切入；页面已在眼前就提前
  const t0 = ctx.flip && !free ? 330 : 80;
  const tIn = t0 + 140, // 揭开完
    tHold = tIn + 170, // 停一拍完
    tLine = tHold + 110, // 合成亮线完
    tDot = tLine + 70; // 亮线收成点
  const pop = tIn + 330;

  const bh = Math.round(
    free ? Math.min(180, Math.max(110, H * 0.2)) : Math.min(250, Math.max(130, H * 0.24)),
  );
  // 带子以头像为中心、旋转过，两端要盖住本页离头像更远的那一边
  const half = Math.max(cx, W - cx);
  const bw = Math.round((2 * half) / Math.cos(TILT) + 2 * bh * Math.abs(Math.sin(TILT)) + 60);

  const wrap = box(
    `left:${cx - bw / 2}px;top:${cy - bh / 2}px;width:${bw}px;height:${bh}px;transform:rotate(-4deg)`,
  );
  const band = box('inset:0;clip-path:inset(-24px 0 -24px 100%)');
  const win = box('inset:0;overflow:hidden;background:#f7c48c');
  const pic = img.cloneNode();
  pic.alt = '';
  // 两眼的中点在原图横向 59% 左右，整张图往左挪，让它落在头像位置
  pic.style.cssText =
    'position:absolute;top:0;left:-26.7%;width:130%;height:100%;max-width:none;' +
    'object-fit:cover;object-position:50% 48%;transform-origin:59% 48%';
  win.appendChild(pic);

  // 上下沿：白线压边，外侧一条细蓝线和很淡的阴影，浅底上才立得住
  const edge = (top) =>
    box(
      `left:0;right:0;height:3px;${top ? 'top:0' : 'bottom:0'};background:#fff;` +
        `box-shadow:0 ${top ? -1.5 : 1.5}px 0 ${SKY},0 ${top ? -3 : 3}px 10px rgba(16,55,120,0.18)`,
    );
  const white = box('inset:0;background:#fff;opacity:0');
  const blue = box(`inset:0;background:${SKY};opacity:0`);
  band.append(win, edge(true), edge(false), white, blue);
  wrap.appendChild(band);

  // 速度线：带里从右向左掠过，位置、长短、先后都错开
  const lines = [];
  const n = 6;
  for (let i = 0; i < n; i++) {
    const len = Math.round(120 + Math.random() * Math.min(180, W * 0.12));
    const y = Math.round(bh * (0.12 + (0.76 * (i + Math.random() * 0.8)) / n));
    const ln = box(
      `left:0;top:${y}px;width:${len}px;height:${i % 2 ? 1 : 2}px;opacity:${(0.5 + Math.random() * 0.3).toFixed(2)};` +
        'background:linear-gradient(90deg,#fff,rgba(255,255,255,0));transform:translateX(-100%)',
    );
    win.appendChild(ln);
    lines.push([ln, len, tIn - 20 + i * 24 + Math.random() * 16]);
  }
  ctx.layer.appendChild(wrap);

  const anims = [];
  const run = (el, kf, opt) => {
    const a = el.animate(kf, { fill: 'both', ...opt });
    anims.push(a);
    return a;
  };
  const snap = 'cubic-bezier(0.16, 0.84, 0.3, 1)';

  // 揭开：快进慢停
  run(band, [{ clipPath: 'inset(-24px 0 -24px 100%)' }, { clipPath: 'inset(-24px 0 -24px 0%)' }], {
    duration: tIn - t0,
    delay: t0,
    easing: snap,
  });
  // 图片：进场时收拢，停的这一拍里缓缓反向滑（视差）
  const inPart = (tIn - t0) / (tHold - t0);
  run(
    pic,
    [
      { transform: 'translateX(5%) scale(1.12)', easing: snap },
      { transform: 'translateX(1%) scale(1.04)', offset: inPart, easing: 'linear' },
      { transform: 'translateX(-1.5%) scale(1.02)' },
    ],
    { duration: tHold - t0, delay: t0 },
  );
  lines.forEach(([ln, len, at]) =>
    run(ln, [{ transform: `translateX(${bw}px)` }, { transform: `translateX(${-len}px)` }], {
      duration: 150 + len * 0.15,
      delay: at,
      easing: 'linear',
    }),
  );
  // 收：上下沿向中线合拢成一道亮线，再沿着带子方向收进头像中心
  const linePart = (tLine - tHold) / (tDot - tHold);
  run(
    band,
    [
      { transform: 'scale(1, 1)', easing: 'cubic-bezier(0.55, 0, 0.9, 0.4)' },
      { transform: 'scale(1, 0.03)', offset: linePart, easing: 'cubic-bezier(0.5, 0, 0.75, 0.2)' },
      { transform: 'scale(0, 0.03)' },
    ],
    { duration: tDot - tHold, delay: tHold },
  );
  // 压到很扁了再盖白：早盖的话整条带子发灰，合上的那一下就不脆了
  run(white, [{ opacity: 0 }, { opacity: 0, offset: 0.6 }, { opacity: 0.9 }], {
    duration: tLine - tHold,
    delay: tHold,
  });
  // 浅底上白线看不见，收线这段换成天蓝
  run(blue, [{ opacity: 0 }, { opacity: 1 }], { duration: tDot - tLine, delay: tLine - 10 });

  // 头像弹出时脚下一圈波纹
  const r0 = size * 1.4;
  const ring = box(
    `left:${cx - r0 / 2}px;top:${cy - r0 / 2}px;width:${r0}px;height:${r0}px;` +
      `border:2px solid ${SKY};border-radius:50%;opacity:0`,
  );
  // 后面还接别的开场时（ctx.chained）不画波纹，头像也不归这一段管
  if (!ctx.chained) ctx.back.appendChild(ring);
  const tRing = pop + 30;
  run(
    ring,
    [
      { transform: `scale(${(1 / 1.4).toFixed(3)})`, opacity: 0.9 },
      { transform: `scale(${(1.8 / 1.4).toFixed(3)})`, opacity: 0 },
    ],
    { duration: 420, delay: tRing, easing: 'cubic-bezier(0.2, 0.7, 0.3, 1)', fill: 'forwards' },
  );

  return {
    start: t0,
    done: tDot,
    pop: pop,
    end: tRing + 440,
    cancel: () => anims.forEach((a) => a.cancel()),
  };
}

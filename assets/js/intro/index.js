// 「你好」页的开场：横带（cutin.js，头像眼神特写）一出现，纸飞机就地停住；横带收成一点之后
// 飞机从停住的地方接着飞，绕头像一圈（loop.js），头像在环心弹出。
import playLoop from './loop.js';
import playCutin from './cutin.js';

export default function play(ctx) {
  const c = playCutin({ ...ctx, chained: true });
  // 特写图没准备好：横带不播，直接播绕圈
  if (!c.done) return playLoop(ctx);
  const home = ctx.home,
    paged = ctx.mode === 'paged';
  // 只有翻页途中飞机才在飞；直接打开 #hello 时它本来就停在停靠点
  const freeze = paged && ctx.flip && home.pathReady;
  let hold = null,
    frozen = false,
    a = null;
  const thaw = () => {
    if (!frozen) return;
    frozen = false;
    delete home.placePlane;
    home.lastL = -1;
  };
  // 比横带露面（c.start）略早一点停
  const t1 = freeze
    ? setTimeout(
        () => {
          hold = { l: home.lenAt(home.u), u: home.u };
          frozen = true;
          // 290ms：和绕圈接管飞机的时刻一致，两边右侧那段实线一样长。
          // 飞机和已飞的细线都不再更新，跟着页面一起上来
          home.placePlane = () => false;
        },
        Math.min(290, c.start),
      )
    : 0;
  // 不停飞机时绕圈自己起飞前有 80ms 预备，提前这么多叫它
  const at = c.done - (paged && !freeze ? 80 : 0);
  const t2 = setTimeout(() => {
    thaw();
    a = playLoop({ ...ctx, flip: false, hold: hold });
    // 绕圈真正开始的这一刻告诉 home.js，它按这个时刻放出本页的进场
    if (ctx.onLoop) ctx.onLoop(a.pop, a.end);
    home.kick();
  }, at);
  return {
    later: true,
    pop: at + (!paged ? 560 : freeze ? 515 : 520),
    end: at + 1300,
    cancel: () => {
      clearTimeout(t1);
      clearTimeout(t2);
      c.cancel();
      thaw();
      if (a && a.cancel) a.cancel();
      home.kick();
    },
  };
}

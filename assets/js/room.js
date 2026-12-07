// 砍刀的房间：Three.js 手搭的场景。所有家具都是程序生成的几何体，
// 只有显示器画面、海报和立牌用了网站里已有的图片。
import * as THREE from 'three';
import { OrbitControls } from '../vendor/three/OrbitControls.js';

const ITEMS = {
  monitor: {
    title: '显示器',
    desc: '屏幕上开着 QuickSay。常用的话和 AI 提示词都存在里面，按 Ctrl+Shift+V 就能呼出来。',
    cta: '去看 QuickSay',
    href: 'work.html#quicksay',
  },
  diary: {
    title: '日记本',
    desc: '我写日记用的是自己做的 LineHush：只有纯文本和图片，敲几个回车就是几个空行。',
    cta: '去看 LineHush',
    href: 'work.html#linehush',
  },
  shelf: {
    title: '书架',
    desc: '书架上放的是我写的 Agent Skills，也就是给 AI 定的工作方法。',
    cta: '去看 Skills',
    href: 'work.html#skills',
  },
  laptop: {
    title: '不关机的电脑',
    desc: '我睡觉的时候它也开着，让 Claude 接着跑。想知道我最近在忙什么，看这里。',
    cta: '最近在忙什么',
    href: './#exp',
  },
  standee: {
    title: '亚克力立牌',
    desc: '这是我的立绘，做成了一个亚克力立牌，摆在桌上陪我写代码。',
    cta: '回到首页',
    href: './',
  },
  keyboard: {
    title: '键盘',
    desc: '这把键盘上很多键都被我用 AutoHotkey 改过，比如按住右 Alt 就能语音输入。',
    cta: '去看小脚本',
    href: 'work.html#scripts',
  },
  frames: {
    title: '墙上的相框',
    desc: '三张都是我在游戏里截的风景照。',
    cta: '',
    href: '',
  },
  window: {
    title: '窗户',
    desc: '外面是湖州的夜。想找我聊聊的话，从这里出去。',
    cta: '联系方式',
    href: './#contact',
  },
};
const root = document.querySelector('.kd');
const stage = root.querySelector('[data-stage]');
const canvas = stage.querySelector('[data-canvas]');
const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
const rendererOptions = { antialias: true, powerPreference: 'high-performance' };
let renderer;
try {
  const context = canvas.getContext('webgl2', rendererOptions);
  if (context) renderer = new THREE.WebGLRenderer({ canvas, context, ...rendererOptions });
} catch {
  // 场景不可用时保留 HTML 中的房间图和物件清单。
}
if (renderer) build();
else root.classList.add('no-webgl');

function build() {
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.autoUpdate = false;
  renderer.shadowMap.needsUpdate = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;

  const scene = new THREE.Scene();
  scene.background = new THREE.Color('#1c1a1f');
  scene.fog = new THREE.Fog('#1c1a1f', 9, 16);

  const camera = new THREE.PerspectiveCamera(42, 1, 0.05, 40);
  const framingCamera = camera.clone();
  const desktopPosition = new THREE.Vector3(2.9, 2.85, 5.4);
  const desktopTarget = new THREE.Vector3(-1, 1.12, -1.23);
  const desktopFov = 39;
  const desktopOverscan = 1.03;
  const tanHalfFov = Math.tan(THREE.MathUtils.degToRad(desktopFov / 2));
  const home = { pos: new THREE.Vector3(), target: new THREE.Vector3() };
  camera.position.set(4.6, 3.1, 5.6);

  const controls = new OrbitControls(camera, canvas);
  controls.enableDamping = true;
  controls.dampingFactor = 0.08;
  controls.enablePan = false;
  controls.minDistance = 1.1;
  controls.maxDistance = 6.2;
  controls.minPolarAngle = 0.35;
  controls.maxPolarAngle = 1.5;
  controls.minAzimuthAngle = -0.25;
  controls.maxAzimuthAngle = 1.35;
  controls.rotateSpeed = 0.6;

  const manager = new THREE.LoadingManager();
  manager.onLoad = startIntro;
  const textures = new THREE.TextureLoader(manager);
  const tex = (url, setup) =>
    textures.load(url, (t) => {
      t.colorSpace = THREE.SRGBColorSpace;
      t.anisotropy = renderer.capabilities.getMaxAnisotropy();
      setup?.(t);
    });

  // ---------- 材质与小工具 ----------
  const mat = (color, extra = {}) =>
    new THREE.MeshStandardMaterial({ color, roughness: 0.8, ...extra });
  const box = (w, h, d, material, x = 0, y = 0, z = 0) => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), material);
    m.position.set(x, y, z);
    m.castShadow = true;
    m.receiveShadow = true;
    return m;
  };
  const canvasTexture = (w, h, draw) => {
    const c = document.createElement('canvas');
    c.width = w;
    c.height = h;
    draw(c.getContext('2d'), w, h);
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = renderer.capabilities.getMaxAnisotropy();
    return t;
  };
  const pickable = [];
  const group = () => {
    const g = new THREE.Group();
    scene.add(g);
    return g;
  };
  const register = (id, ...meshes) => {
    for (const m of meshes) {
      m.userData.id = id;
      pickable.push(m);
    }
  };

  // ---------- 房间 ----------
  const floorTex = canvasTexture(1024, 1024, (g, w, h) => {
    const rows = 10;
    for (let r = 0; r < rows; r += 1) {
      let x = (r % 2) * -180;
      while (x < w) {
        const len = 260 + ((r * 97 + x) % 140);
        const shade = 92 + ((r * 31 + x * 7) % 18);
        g.fillStyle = `hsl(27, 34%, ${shade / 3.1}%)`;
        g.fillRect(x, (r * h) / rows, len, h / rows);
        g.fillStyle = 'rgba(0,0,0,0.25)';
        g.fillRect(x, (r * h) / rows, 2, h / rows);
        x += len;
      }
      g.fillStyle = 'rgba(0,0,0,0.3)';
      g.fillRect(0, (r * h) / rows, w, 2);
    }
  });
  floorTex.wrapS = floorTex.wrapT = THREE.RepeatWrapping;
  floorTex.repeat.set(2, 2);
  const floor = new THREE.Mesh(
    new THREE.PlaneGeometry(8, 8),
    mat('#ffffff', { map: floorTex, roughness: 0.7 }),
  );
  floor.rotation.x = -Math.PI / 2;
  floor.position.set(0.5, 0, 1);
  floor.receiveShadow = true;
  scene.add(floor);

  const wallMat = mat('#c9b8a6', { roughness: 0.95 });
  const backWall = new THREE.Mesh(new THREE.PlaneGeometry(8, 4.2), wallMat);
  backWall.position.set(0.5, 2.1, -2.6);
  backWall.receiveShadow = true;
  scene.add(backWall);
  const doorZ = 1.0;
  const doorWidth = 0.9;
  const doorHeight = 2.05;
  const doorBack = doorZ - doorWidth / 2;
  const doorFront = doorZ + doorWidth / 2;
  const leftWallMat = mat('#bfae9c', { roughness: 0.95 });
  for (const [from, to, bottom] of [
    [-3, doorBack, 0],
    [doorBack, doorFront, doorHeight],
    [doorFront, 5, 0],
  ]) {
    const panel = new THREE.Mesh(new THREE.PlaneGeometry(to - from, 4.2 - bottom), leftWallMat);
    panel.rotation.y = Math.PI / 2;
    panel.position.set(-3, (bottom + 4.2) / 2, (from + to) / 2);
    panel.receiveShadow = true;
    scene.add(panel);
  }
  const trim = mat('#efe6da', { roughness: 0.6 });
  scene.add(box(8, 0.12, 0.03, trim, 0.5, 0.06, -2.585));
  for (const [from, to] of [
    [-3, doorBack],
    [doorFront, 5],
  ]) {
    scene.add(box(0.03, 0.12, to - from, trim, -2.985, 0.06, (from + to) / 2));
  }

  // 门框坐标系中，+Z 朝室内，+X 朝房间后墙。
  const doorway = new THREE.Group();
  doorway.position.set(-3, 0, doorZ);
  doorway.rotation.y = Math.PI / 2;
  scene.add(doorway);
  const doorFrame = new THREE.Group();
  doorway.add(doorFrame);
  const oak = mat('#947052', { roughness: 0.58 });
  const jamb = mat('#baa281', { roughness: 0.64 });
  const joinery = mat('#6c4b36', { roughness: 0.66 });
  for (const x of [-0.472, 0.472]) {
    doorFrame.add(box(0.055, 2.1, 0.16, jamb, x, 1.05, -0.023));
    doorFrame.add(box(0.012, 2.05, 0.15, joinery, Math.sign(x) * 0.449, 1.025, -0.085));
  }
  doorFrame.add(box(0.999, 0.055, 0.16, jamb, 0, 2.075, -0.023));
  doorFrame.add(box(0.9, 0.018, 0.14, joinery, 0, 2.042, -0.085));

  const doorLeaf = new THREE.Group();
  doorLeaf.position.set(0.438, 0, 0.015);
  doorway.add(doorLeaf);
  const leafWidth = 0.867;
  const leafCenter = -leafWidth / 2;
  doorLeaf.add(box(leafWidth, 2.013, 0.033, oak, leafCenter, 1.0195));
  for (const x of [-0.06, -leafWidth + 0.06]) {
    doorLeaf.add(box(0.12, 2.013, 0.024, oak, x, 1.0195, 0.025));
  }
  for (const [y, h] of [
    [0.079, 0.132],
    [0.878, 0.126],
    [1.955, 0.142],
  ]) {
    doorLeaf.add(box(leafWidth - 0.24, h, 0.024, oak, leafCenter, y, 0.025));
  }
  for (const [y, h] of [
    [0.4465, 0.603],
    [1.416, 0.876],
  ]) {
    const w = leafWidth - 0.28;
    for (const side of [-1, 1]) {
      doorLeaf.add(
        box(w + 0.03, 0.018, 0.011, joinery, leafCenter, y + (side * (h + 0.018)) / 2, 0.019),
      );
      doorLeaf.add(box(0.018, h, 0.011, joinery, leafCenter + (side * (w + 0.018)) / 2, y, 0.019));
    }
    doorLeaf.add(box(w, h, 0.004, mat('#866146'), leafCenter, y, 0.018));
  }
  const brass = mat('#bf9a61', { roughness: 0.31, metalness: 0.48 });
  const rose = new THREE.Mesh(new THREE.CylinderGeometry(0.034, 0.034, 0.009, 24), brass);
  rose.rotation.x = Math.PI / 2;
  rose.position.set(-0.789, 0.985, 0.041);
  const knob = new THREE.Mesh(new THREE.SphereGeometry(0.024, 24, 16), brass);
  knob.position.set(-0.789, 0.985, 0.069);
  knob.scale.z = 0.8;
  doorLeaf.add(rose, knob);
  const daylight = new THREE.Mesh(
    new THREE.PlaneGeometry(0.898, 2.033),
    new THREE.MeshBasicMaterial({
      toneMapped: false,
      transparent: true,
      map: canvasTexture(128, 256, (g, w, h) => {
        const gradient = g.createLinearGradient(0, 0, 0, h);
        gradient.addColorStop(0, '#DCEBFF');
        gradient.addColorStop(1, '#FFFFFF');
        g.fillStyle = gradient;
        g.fillRect(0, 0, w, h);
      }),
    }),
  );
  daylight.position.set(0, 1.018, -0.092);
  daylight.visible = false;
  doorway.add(daylight);

  const seams = new THREE.Group();
  const seam = new THREE.MeshBasicMaterial({
    color: '#e7f2ff',
    toneMapped: false,
    transparent: true,
  });
  for (const [w, h, x, y] of [
    [0.012, 2.013, -0.436, 1.0195],
    [0.89, 0.012, 0, 0.006],
    [0.89, 0.011, 0, 2.0335],
  ]) {
    const gap = new THREE.Mesh(new THREE.PlaneGeometry(w, h), seam);
    gap.position.set(x, y, 0.058);
    seams.add(gap);
  }
  doorway.add(seams);

  const openSpill = new THREE.Mesh(
    new THREE.PlaneGeometry(1, 1),
    new THREE.MeshBasicMaterial({
      color: '#dcebff',
      side: THREE.DoubleSide,
      toneMapped: false,
      transparent: true,
      depthWrite: false,
      map: canvasTexture(128, 256, (g, w, h) => {
        const fade = g.createLinearGradient(0, h, 0, 0);
        fade.addColorStop(0, 'rgba(255,255,255,0.75)');
        fade.addColorStop(0.65, 'rgba(255,255,255,0.37)');
        fade.addColorStop(1, 'rgba(255,255,255,0)');
        g.filter = 'blur(3px)';
        g.fillStyle = fade;
        g.fillRect(5, 0, w - 10, h + 5);
      }),
    }),
  );
  const spillPositions = openSpill.geometry.attributes.position;
  spillPositions.setXYZ(0, 0.06, 0.006, 1.58);
  spillPositions.setXYZ(1, 0.72, 0.006, 1.58);
  spillPositions.setXYZ(2, -0.43, 0.006, 0);
  spillPositions.setXYZ(3, 0.23, 0.006, 0);
  openSpill.geometry.computeBoundingSphere();
  doorway.add(openSpill);
  openSpill.visible = false;
  const sunlight = new THREE.SpotLight('#dcebff', 0, 3.5, 0.43, 0.72, 2);
  sunlight.position.set(-0.24, 1.51, 0.02);
  sunlight.target.position.set(0.14, 0, 1.05);
  doorway.add(sunlight, sunlight.target);

  // 门洞的拾取范围固定，门扇旋转时指针停在原处也能保持开门。
  const doorHit = new THREE.Mesh(
    new THREE.BoxGeometry(0.999, 2.1, 0.04),
    new THREE.MeshBasicMaterial({ visible: false }),
  );
  doorHit.position.set(0, 1.05, 0.031);
  doorway.add(doorHit);
  register('door', doorHit, ...doorLeaf.children);

  let doorStart = 0;
  let doorFrom = 0;
  let doorAmount = 0;
  let doorTarget = 0;
  function setDoor(open) {
    const target = Number(open);
    if (target === doorTarget) return;
    doorFrom = doorAmount;
    doorTarget = target;
    doorStart = performance.now();
  }
  function updateDoor(now) {
    if (doorAmount === doorTarget) return;
    const t = reduceMotion ? 1 : Math.min(1, (now - doorStart) / 500);
    doorAmount = THREE.MathUtils.lerp(doorFrom, doorTarget, t * t * (3 - 2 * t));
    const amount = doorAmount;
    doorLeaf.rotation.y = amount * THREE.MathUtils.degToRad(38);
    daylight.visible = openSpill.visible = amount > 0;
    seams.visible = amount < 1;
    daylight.material.opacity = openSpill.material.opacity = amount;
    seam.opacity = 1 - amount;
    sunlight.intensity = amount * 8.5;
    renderer.shadowMap.needsUpdate = true;
    return true;
  }

  const rug = new THREE.Mesh(
    new THREE.CircleGeometry(1.35, 64),
    mat('#ffffff', {
      map: canvasTexture(512, 512, (g, w) => {
        g.fillStyle = '#4b3c47';
        g.fillRect(0, 0, w, w);
        for (let i = 0; i < 6; i += 1) {
          g.strokeStyle = i % 2 ? '#5d4a57' : '#e2672b';
          g.globalAlpha = i % 2 ? 1 : 0.55;
          g.lineWidth = i % 2 ? 14 : 4;
          g.beginPath();
          g.arc(w / 2, w / 2, 70 + i * 32, 0, Math.PI * 2);
          g.stroke();
        }
      }),
    }),
  );
  rug.rotation.x = -Math.PI / 2;
  rug.position.set(0.1, 0.004, -0.55);
  rug.receiveShadow = true;
  scene.add(rug);

  // ---------- 书桌 ----------
  const wood = mat('#8a6448', { roughness: 0.55 });
  const deskTop = box(2.5, 0.06, 0.85, wood, -0.05, 0.76, -2.1);
  scene.add(deskTop);
  const legMat = mat('#3a3440', { roughness: 0.5, metalness: 0.3 });
  for (const [x, z] of [
    [-1.25, -2.45],
    [1.15, -2.45],
    [-1.25, -1.75],
    [1.15, -1.75],
  ])
    scene.add(box(0.05, 0.73, 0.05, legMat, x, 0.365, z));

  // 显示器（QuickSay）
  const monitor = group();
  const bezel = mat('#141317', { roughness: 0.4, metalness: 0.2 });
  monitor.add(box(0.06, 0.3, 0.06, bezel, 0, 0.94, -2.33));
  monitor.add(box(0.28, 0.02, 0.18, bezel, 0, 0.8, -2.33));
  const monitorBody = box(1.0, 0.58, 0.04, bezel, 0, 1.25, -2.3);
  monitor.add(monitorBody);
  const screen = new THREE.Mesh(
    new THREE.PlaneGeometry(0.96, 0.54),
    // 显示器是关着的：黑屏
    new THREE.MeshBasicMaterial({ color: '#06070a', toneMapped: false }),
  );
  screen.position.set(0, 1.25, -2.278);
  monitor.add(screen);
  monitor.position.x = -0.25;
  register('monitor', monitorBody, screen);
  const screenGlow = new THREE.PointLight('#bcd4ff', 0, 2.2, 2);
  screenGlow.position.set(-0.25, 1.25, -1.9);
  scene.add(screenGlow);

  // 键盘（脚本）
  const keyboard = group();
  const keyTex = canvasTexture(512, 160, (g, w, h) => {
    g.fillStyle = '#2b2830';
    g.fillRect(0, 0, w, h);
    const cols = 15;
    for (let r = 0; r < 5; r += 1)
      for (let c = 0; c < cols; c += 1) {
        g.fillStyle =
          r === 4 && c > 3 && c < 11 ? '#3b3742' : (r + c) % 7 === 0 ? '#e2672b' : '#efe9e1';
        if (r === 4 && c > 4 && c < 11) continue;
        g.fillRect(
          6 + (c * (w - 12)) / cols,
          6 + (r * (h - 12)) / 5,
          (w - 12) / cols - 6,
          (h - 12) / 5 - 6,
        );
      }
    g.fillStyle = '#efe9e1';
    g.fillRect(
      6 + (5 * (w - 12)) / 15,
      6 + (4 * (h - 12)) / 5,
      (6 * (w - 12)) / 15 - 6,
      (h - 12) / 5 - 6,
    );
  });
  const keyMats = Array(6).fill(mat('#2b2830'));
  keyMats[2] = mat('#ffffff', { map: keyTex, roughness: 0.6 });
  const kb = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.025, 0.18), keyMats);
  kb.position.set(-0.25, 0.805, -1.83);
  kb.castShadow = kb.receiveShadow = true;
  keyboard.add(kb);
  register('keyboard', kb);

  // 笔记本电脑 + 主机（不关机的电脑）
  const laptop = group();
  const alu = mat('#8f8a95', { roughness: 0.35, metalness: 0.6 });
  const base = box(0.44, 0.02, 0.3, alu, 0, 0.8, 0);
  laptop.add(base);
  const lid = new THREE.Group();
  lid.position.set(0, 0.81, -0.15);
  lid.rotation.x = -0.32;
  const lidBody = box(0.44, 0.29, 0.015, alu, 0, 0.145, 0);
  lid.add(lidBody);
  const termCanvas = document.createElement('canvas');
  termCanvas.width = 512;
  termCanvas.height = 330;
  const termTex = new THREE.CanvasTexture(termCanvas);
  termTex.colorSpace = THREE.SRGBColorSpace;
  const drawTerm = (caret) => {
    const g = termCanvas.getContext('2d');
    g.fillStyle = '#17161a';
    g.fillRect(0, 0, 512, 330);
    g.font = '22px "JetBrains Mono", Consolas, monospace';
    const lines = [
      ['#8f8a95', '~/LineHush'],
      ['#f0a072', '$ claude'],
      ['#cfc9c0', '> 未保存的修改先暂存，防崩溃'],
      ['#f6c8a6', '● 好的，先看看 SaveQueue…'],
      ['#f6c8a6', '● 已改好 3 处，正在跑测试'],
      ['#8fd19e', '✓ 测试通过'],
    ];
    lines.forEach(([color, text], i) => {
      g.fillStyle = color;
      g.fillText(text, 22, 44 + i * 42);
    });
    if (caret) {
      g.fillStyle = '#e2672b';
      g.fillRect(22, 44 + lines.length * 42 - 20, 12, 24);
    }
    termTex.needsUpdate = true;
  };
  drawTerm(true);
  const termScreen = new THREE.Mesh(
    new THREE.PlaneGeometry(0.4, 0.26),
    new THREE.MeshBasicMaterial({ map: termTex, toneMapped: false }),
  );
  termScreen.position.set(0, 0.145, 0.009);
  lid.add(termScreen);
  laptop.add(lid);
  laptop.position.set(0.72, 0, -1.98);
  laptop.rotation.y = -0.35;
  const tower = box(
    0.24,
    0.5,
    0.5,
    mat('#1f1d23', { roughness: 0.4, metalness: 0.3 }),
    0.92,
    0.25,
    -2.1,
  );
  scene.add(tower);
  const led = new THREE.Mesh(
    new THREE.BoxGeometry(0.012, 0.42, 0.012),
    new THREE.MeshBasicMaterial({ color: '#ff8a4c', toneMapped: false }),
  );
  led.position.set(0.795, 0.25, -1.88);
  scene.add(led);
  const ledLight = new THREE.PointLight('#ff8a4c', 1.2, 1.6, 2);
  ledLight.position.set(0.7, 0.3, -1.75);
  scene.add(ledLight);
  register('laptop', base, lidBody, termScreen, tower, led);
  // 主机在桌子底下，点它也算点电脑，但取景和卡片位置只跟着桌上的笔记本
  tower.userData.aside = led.userData.aside = true;

  // 日记本（LineHush）
  const diary = group();
  const cover = box(0.25, 0.035, 0.33, mat('#e2672b', { roughness: 0.6 }), 0, 0.797, 0);
  const pages = box(0.235, 0.028, 0.315, mat('#fbf6ee'), 0.006, 0.797, 0);
  pages.position.y = 0.798;
  const band = box(0.012, 0.037, 0.33, mat('#f6d7bf'), 0.07, 0.797, 0);
  diary.add(cover, pages, band);
  diary.position.set(-1.0, 0, -1.92);
  diary.rotation.y = 0.28;
  const pen = new THREE.Mesh(new THREE.CylinderGeometry(0.006, 0.006, 0.16, 12), mat('#1f1b17'));
  pen.rotation.z = Math.PI / 2;
  pen.rotation.y = 0.5;
  pen.position.set(-0.78, 0.79, -1.82);
  pen.castShadow = true;
  scene.add(pen);
  register('diary', cover, pages, band);

  // 亚克力立牌
  const standee = group();
  const standeeTex = tex('assets/img/standee.webp');
  const figure = new THREE.Mesh(
    new THREE.PlaneGeometry(0.22, 0.59),
    new THREE.MeshStandardMaterial({
      map: standeeTex,
      emissiveMap: standeeTex,
      emissive: '#ffffff',
      emissiveIntensity: 0.22,
      transparent: true,
      alphaTest: 0.4,
      roughness: 0.4,
      side: THREE.DoubleSide,
    }),
  );
  figure.position.set(0, 1.1, 0);
  figure.castShadow = true;
  const acrylic = new THREE.Mesh(
    new THREE.BoxGeometry(0.24, 0.61, 0.008),
    new THREE.MeshPhysicalMaterial({
      color: '#ffffff',
      roughness: 0.05,
      transparent: true,
      opacity: 0.07,
      clearcoat: 1,
      depthWrite: false,
    }),
  );
  acrylic.position.copy(figure.position);
  const standBase = new THREE.Mesh(
    new THREE.BoxGeometry(0.26, 0.018, 0.1),
    new THREE.MeshPhysicalMaterial({
      color: '#f6f2ff',
      roughness: 0.1,
      transparent: true,
      opacity: 0.55,
      clearcoat: 1,
    }),
  );
  standBase.position.set(0, 0.799, 0);
  standee.add(figure, acrylic, standBase);
  standee.position.set(0.34, 0, -2.05);
  standee.rotation.y = 0.25;
  register('standee', figure, acrylic, standBase);

  // 台灯
  const lampMat = mat('#2d2a33', { roughness: 0.4, metalness: 0.4 });
  const lampBase = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.09, 0.025, 32), lampMat);
  lampBase.position.set(-0.95, 0.802, -2.35);
  const lampArm = new THREE.Mesh(new THREE.CylinderGeometry(0.01, 0.01, 0.55, 12), lampMat);
  lampArm.position.set(-0.95, 1.07, -2.35);
  const lampHead = new THREE.Mesh(
    new THREE.ConeGeometry(0.1, 0.14, 32, 1, true),
    mat('#e2672b', { side: THREE.DoubleSide }),
  );
  lampHead.position.set(-0.86, 1.32, -2.25);
  lampHead.rotation.z = -0.5;
  const bulb = new THREE.Mesh(
    new THREE.SphereGeometry(0.03, 16, 16),
    new THREE.MeshBasicMaterial({ color: '#fff1d6' }),
  );
  bulb.position.set(-0.84, 1.28, -2.23);
  scene.add(lampBase, lampArm, lampHead, bulb);
  const lampLight = new THREE.SpotLight('#ffc28a', 9, 5, 0.95, 0.6, 1.6);
  lampLight.position.copy(bulb.position);
  lampLight.target.position.set(-0.35, 0.75, -1.85);
  lampLight.castShadow = true;
  lampLight.shadow.mapSize.set(1024, 1024);
  lampLight.shadow.bias = -0.0006;
  scene.add(lampLight, lampLight.target);

  // 马克杯
  const mug = new THREE.Mesh(
    new THREE.CylinderGeometry(0.04, 0.036, 0.09, 24),
    mat('#f4efe8', { roughness: 0.3 }),
  );
  mug.position.set(0.35, 0.835, -1.8);
  mug.castShadow = true;
  scene.add(mug);

  // 书架（Skills）
  const shelf = group();
  const shelfWood = mat('#6e5039', { roughness: 0.6 });
  const W = 0.85;
  const H = 1.85;
  const D = 0.3;
  const shelfParts = [
    box(0.03, H, D, shelfWood, -W / 2, H / 2, 0),
    box(0.03, H, D, shelfWood, W / 2, H / 2, 0),
    box(W, 0.03, D, shelfWood, 0, H, 0),
    box(W, 0.02, D, shelfWood.clone(), 0, H / 2, -D / 2 + 0.01),
  ];
  shelfParts[3].scale.set(1, H / 0.02, 0.05);
  const palette = [
    '#e2672b',
    '#3f6f9b',
    '#efe6da',
    '#8fae79',
    '#b99ad0',
    '#d9b26a',
    '#c95f4b',
    '#5a7f8f',
  ];
  let seed = 7;
  const rand = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  for (let s = 0; s < 4; s += 1) {
    const y = 0.05 + s * 0.45;
    shelfParts.push(box(W, 0.03, D, shelfWood, 0, y, 0));
    let x = -W / 2 + 0.04;
    while (x < W / 2 - 0.08) {
      const bw = 0.03 + rand() * 0.04;
      const bh = 0.24 + rand() * 0.12;
      if (rand() > 0.88 && s > 0) {
        x += 0.07;
        continue;
      }
      const book = box(
        bw,
        bh,
        0.2 + rand() * 0.05,
        mat(palette[Math.floor(rand() * palette.length)], { roughness: 0.7 }),
        x + bw / 2,
        y + 0.015 + bh / 2,
        0.02,
      );
      if (rand() > 0.85) book.rotation.z = -0.18;
      shelfParts.push(book);
      x += bw + 0.006;
    }
  }
  shelf.add(...shelfParts);
  shelf.position.set(1.95, 0, -2.42);
  register('shelf', ...shelfParts);

  // 墙上的相框
  const posters = group();
  const frameMat = mat('#f4efe8', { roughness: 0.5 });
  [
    ['assets/img/poster-sunset.jpg', -1.15, 2.05, 0.82, -0.03],
    ['assets/img/poster-tree.jpg', -0.15, 2.18, 0.74, 0.015],
    ['assets/img/poster-flowers.jpg', 0.78, 1.98, 0.62, 0.035],
  ].forEach(([url, x, y, w, tilt], index) => {
    const h = w * (665 / 1200);
    const frame = box(w + 0.06, h + 0.06, 0.025, frameMat, x, y, -2.58);
    frame.rotation.z = tilt;
    const art = new THREE.Mesh(
      new THREE.PlaneGeometry(w, h),
      mat('#ffffff', { map: tex(url), roughness: 0.55 }),
    );
    art.position.set(x, y, -2.565);
    art.rotation.z = tilt;
    posters.add(frame, art);
    register(`poster${index + 1}`, frame, art);
  });

  // 窗户（左墙）
  const windowGroup = group();
  const sky = new THREE.Mesh(
    new THREE.PlaneGeometry(1.3, 1.25),
    new THREE.MeshBasicMaterial({
      toneMapped: false,
      map: canvasTexture(520, 500, (g, w, h) => {
        const grad = g.createLinearGradient(0, 0, 0, h);
        grad.addColorStop(0, '#0b1230');
        grad.addColorStop(1, '#2b2f5a');
        g.fillStyle = grad;
        g.fillRect(0, 0, w, h);
        let s = 3;
        const r = () => (s = (s * 48271) % 2147483647) / 2147483647;
        for (let i = 0; i < 70; i += 1) {
          g.fillStyle = `rgba(255,255,255,${0.3 + r() * 0.7})`;
          const size = r() > 0.9 ? 3 : 1.6;
          g.fillRect(r() * w, r() * h * 0.75, size, size);
        }
        g.fillStyle = '#fff3d6';
        g.shadowColor = '#fff3d6';
        g.shadowBlur = 40;
        g.beginPath();
        g.arc(w * 0.7, h * 0.26, 36, 0, Math.PI * 2);
        g.fill();
        g.shadowBlur = 0;
        g.fillStyle = '#141a3a';
        for (let i = 0; i < 9; i += 1) {
          const bw = 40 + r() * 40;
          const bh = 60 + r() * 120;
          const bx = i * 60 - 10;
          g.fillRect(bx, h - bh, bw, bh);
          g.fillStyle = 'rgba(255, 200, 130, 0.8)';
          for (let k = 0; k < 6; k += 1)
            if (r() > 0.55)
              g.fillRect(bx + 6 + r() * (bw - 14), h - bh + 10 + r() * (bh - 20), 5, 7);
          g.fillStyle = '#141a3a';
        }
      }),
    }),
  );
  sky.rotation.y = Math.PI / 2;
  sky.position.set(-2.985, 1.9, -0.7);
  const winFrame = mat('#efe6da', { roughness: 0.5 });
  const winParts = [
    box(0.06, 0.07, 1.42, winFrame, -2.97, 2.56, -0.7),
    box(0.1, 0.07, 1.5, winFrame, -2.94, 1.24, -0.7),
    box(0.06, 1.36, 0.07, winFrame, -2.97, 1.9, -1.39),
    box(0.06, 1.36, 0.07, winFrame, -2.97, 1.9, -0.01),
    box(0.04, 1.3, 0.035, winFrame, -2.97, 1.9, -0.7),
    box(0.04, 0.035, 1.35, winFrame, -2.97, 1.9, -0.7),
  ];
  windowGroup.add(sky, ...winParts);
  register('window', sky, ...winParts);
  const moon = new THREE.DirectionalLight('#9fb4ff', 0.9);
  moon.position.set(-5, 3.2, -0.4);
  moon.target.position.set(0, 0.5, -0.6);
  scene.add(moon, moon.target);

  // 椅子
  const chairMat = mat('#2f2b36', { roughness: 0.6 });
  const chair = new THREE.Group();
  const seat = box(0.48, 0.07, 0.46, chairMat, 0, 0.5, 0);
  const back = box(0.46, 0.55, 0.06, chairMat, 0, 0.86, 0.24);
  back.rotation.x = -0.1;
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.42, 12), legMat);
  pole.position.set(0, 0.25, 0);
  const foot = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.26, 0.03, 5), legMat);
  foot.position.set(0, 0.04, 0);
  chair.add(seat, back, pole, foot);
  // 椅子被拉开、转向一边，像刚有人起身
  chair.position.set(-1.55, 0, -1.05);
  chair.rotation.y = -0.9;
  scene.add(chair);

  // 绿植
  const pot = new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.13, 0.32, 24), mat('#d9cbb8'));
  pot.position.set(-2.45, 0.16, -2.1);
  pot.castShadow = true;
  scene.add(pot);
  const leaf = mat('#5f7f52', { roughness: 0.8 });
  [
    [0, 0.5, 0, 0.2],
    [0.1, 0.65, 0.05, 0.16],
    [-0.08, 0.7, -0.06, 0.15],
    [0.02, 0.82, 0.02, 0.12],
  ].forEach(([x, y, z, r]) => {
    const s = new THREE.Mesh(new THREE.IcosahedronGeometry(r, 1), leaf);
    s.position.set(-2.45 + x, y, -2.1 + z);
    s.castShadow = true;
    scene.add(s);
  });

  // 环境光
  scene.add(new THREE.HemisphereLight('#ffe7d1', '#2a2430', 0.55));
  scene.add(new THREE.AmbientLight('#ffffff', 0.08));
  const fill = new THREE.PointLight('#ffd7b0', 2.2, 7, 2);
  fill.position.set(1.8, 2.6, 0.8);
  scene.add(fill);

  // ---------- 导航与卡片 ----------
  const navWrap = root.querySelector('[data-navwrap]');
  const nav = navWrap.querySelector('nav');
  const currentLink = nav.querySelector('[aria-current="page"]');
  const bubble = nav.querySelector('[data-nav-bubble]');
  const bubbleTo = (link) => {
    bubble.style.width = `${link.offsetWidth}px`;
    bubble.style.transform = `translate3d(${link.offsetLeft}px,0,0)`;
    bubble.style.opacity = '1';
  };
  for (const link of nav.querySelectorAll('a')) {
    link.addEventListener('pointerenter', () => bubbleTo(link));
    link.addEventListener('focus', () => bubbleTo(link));
  }
  nav.addEventListener('pointerleave', () => bubbleTo(currentLink));
  nav.addEventListener('focusout', (event) => {
    if (!nav.contains(event.relatedTarget)) bubbleTo(currentLink);
  });

  const card = root.querySelector('[data-card]');
  const cardTitle = card.querySelector('h2');
  const cardBody = card.querySelector('[data-body]');
  const cardGo = card.querySelector('.rm-go');
  const cardGoLabel = cardGo.querySelector('span');
  const cardFrames = card.querySelector('[data-frames]');
  const cardIcons = [...card.querySelectorAll('[data-icon]')];
  const closeButton = card.querySelector('[data-x]');
  const mobileDoor = root.querySelector('.rm-doorbtn');
  let active = null;
  let openedWithKeyboard = false;
  let returnView = null;
  let leaveTimer;
  let touched = false;
  let glintTimer;
  const storageKey = 'kd-room-seen';
  const seen = new Set();
  try {
    for (const id of JSON.parse(sessionStorage.getItem(storageKey) ?? '[]')) seen.add(id);
  } catch {
    // 存储不可用时，已读状态留在本页。
  }

  const anchorOf = {
    monitor: new THREE.Vector3(-0.25, 1.59, -2.28),
    diary: new THREE.Vector3(-1.0, 0.87, -1.92),
    shelf: new THREE.Vector3(1.95, 1.93, -2.3),
    laptop: new THREE.Vector3(0.72, 1.15, -2.06),
    standee: new THREE.Vector3(0.34, 1.43, -2.05),
    keyboard: new THREE.Vector3(-0.25, 0.87, -1.78),
    poster1: new THREE.Vector3(-1.15, 2.34, -2.55),
    poster2: new THREE.Vector3(-0.15, 2.44, -2.55),
    poster3: new THREE.Vector3(0.78, 2.19, -2.55),
    window: new THREE.Vector3(-2.95, 2.62, -0.7),
    door: new THREE.Vector3(-2.97, 2.12, doorZ),
  };
  scene.updateMatrixWorld(true);
  const hotspots = [...root.querySelectorAll('[data-hot]')].map((el) => {
    const id = el.dataset.hot;
    const item = id.startsWith('poster') ? 'frames' : id;
    const bounds = new THREE.Box3();
    for (const mesh of pickable) {
      if (mesh.userData.id === id && !mesh.userData.aside && (id !== 'door' || mesh === doorHit)) {
        bounds.expandByObject(mesh, true);
      }
    }
    if (id !== 'door') el.dataset.seen = String(seen.has(item));
    return {
      id,
      item,
      el,
      bounds,
      anchor: anchorOf[id],
      tip: el.querySelector('.rm-tip'),
      x: 0,
    };
  });
  const byId = new Map(hotspots.map((hot) => [hot.id, hot]));
  const doorHot = byId.get('door');

  function touchRoom() {
    touched = true;
    clearTimeout(glintTimer);
    root.removeAttribute('data-glint');
  }

  function flash() {
    for (const [index, hot] of [...hotspots].sort((a, b) => a.x - b.x).entries()) {
      hot.el.style.setProperty('--gd', `${index * 0.14}s`);
    }
    root.setAttribute('data-glint', '1');
    glintTimer = setTimeout(() => root.removeAttribute('data-glint'), 2500);
  }

  function setExpanded(hot, expanded) {
    hot.el.dataset.open = String(expanded);
    hot.el.setAttribute('aria-expanded', String(expanded));
  }

  function choose(hot, withKeyboard = false) {
    touchRoom();
    if (active === hot) {
      closeCard();
      return;
    }
    if (active) setExpanded(active, false);
    returnView ??= { pos: camera.position.clone(), target: controls.target.clone() };
    active = hot;
    openedWithKeyboard = withKeyboard;
    quietHover();

    clearTimeout(leaveTimer);
    const item = ITEMS[hot.item];
    card.hidden = false;
    card.inert = true;
    card.setAttribute('data-pending', '');
    card.removeAttribute('data-k');
    card.removeAttribute('data-out');
    card.dataset.side = width < 720 ? 'sheet' : 'right';
    cardTitle.textContent = item.title;
    cardBody.textContent = item.desc;
    for (const icon of cardIcons) icon.hidden = icon.dataset.icon !== hot.item;
    cardFrames.hidden = hot.item !== 'frames';
    if (item.href) {
      cardGo.setAttribute('href', item.href);
      cardGoLabel.textContent = item.cta;
      card.append(cardGo);
    } else {
      cardGo.remove();
    }
    root.setAttribute('data-zoomed', '1');
    root.toggleAttribute('data-carded', width < 720);
    focusOn(hot, () => {
      setExpanded(hot, true);
      seen.add(hot.item);
      for (const other of hotspots) {
        if (other.item === hot.item) other.el.dataset.seen = 'true';
      }
      try {
        sessionStorage.setItem(storageKey, JSON.stringify([...seen]));
      } catch {
        // 已读灯仍可在当前页面显示。
      }
      card.inert = false;
      card.removeAttribute('data-pending');
      card.dataset.k = 'a';
      if (withKeyboard) closeButton.focus({ preventScroll: true });
    });
  }

  function closeCard() {
    if (!active) return;
    const hot = active;
    active = null;
    setExpanded(hot, false);
    quietHover();
    moveCamera(returnView.pos, returnView.target, 1.1, () => {
      returnView = null;
    });
    root.removeAttribute('data-zoomed');
    root.removeAttribute('data-carded');
    card.inert = true;
    if (reduceMotion || card.hasAttribute('data-pending')) {
      card.hidden = true;
    } else {
      card.dataset.out = 'true';
      leaveTimer = setTimeout(() => {
        card.hidden = true;
      }, 260);
    }
    if (openedWithKeyboard) hot.el.focus({ preventScroll: true });
    openedWithKeyboard = false;
  }

  closeButton.addEventListener('click', closeCard);
  document.addEventListener('keydown', (event) => {
    if (event.key === 'Escape' && active) {
      event.preventDefault();
      closeCard();
    }
  });
  document.addEventListener('pointerdown', (event) => {
    if (active && !card.contains(event.target) && !event.target.closest('a, button, canvas')) {
      closeCard();
    }
  });

  // ---------- 投影与摆放 ----------
  const clamp = THREE.MathUtils.clamp;
  const projected = new THREE.Vector3();
  let width;
  let height;
  let needsRender = true;
  let cameraChanged = false;
  controls.addEventListener('change', () => {
    cameraChanged = true;
  });

  function screenBounds(hot, view = camera) {
    const { min, max } = hot.bounds;
    let l = Infinity,
      t = Infinity,
      r = -Infinity,
      b = -Infinity;
    for (const x of [min.x, max.x]) {
      for (const y of [min.y, max.y]) {
        for (const z of [min.z, max.z]) {
          projected.set(x, y, z).applyMatrix4(view.matrixWorldInverse);
          if (projected.z >= -view.near) continue;
          projected.applyMatrix4(view.projectionMatrix);
          const sx = ((projected.x + 1) * width) / 2;
          const sy = ((1 - projected.y) * height) / 2;
          l = Math.min(l, sx);
          t = Math.min(t, sy);
          r = Math.max(r, sx);
          b = Math.max(b, sy);
        }
      }
    }
    return l === Infinity ? null : { l, t, r, b };
  }

  function cardPlacement(hot, bounds, view) {
    if (width < 720) return { side: 'sheet', x: 12, y: 0 };
    const a = { ...bounds };
    a.l = clamp(a.l, 0, width);
    a.r = clamp(a.r, 0, width);
    a.t = clamp(a.t, 0, height);
    a.b = clamp(a.b, 0, height);
    const cx = (a.l + a.r) / 2;
    const cy = (a.t + a.b) / 2;
    const w = card.offsetWidth;
    const h = card.offsetHeight;
    const gap = 18,
      pad = 16,
      top = 80;
    const vy = clamp(cy - h / 2, top, Math.max(top, height - h - pad));
    const hx = clamp(cx - w / 2, pad, width - w - pad);
    const side = cx > width * 0.55 ? 'left' : 'right';
    const candidates = {
      left: { side: 'left', x: a.l - gap - w, y: vy },
      right: { side: 'right', x: a.r + gap, y: vy },
      below: { side: 'below', x: hx, y: a.b + gap },
      above: { side: 'above', x: hx, y: a.t - gap - h },
    };
    const others = hotspots
      .filter((other) => other !== hot)
      .map((other) => screenBounds(other, view))
      .filter(Boolean);
    const order = [side, side === 'left' ? 'right' : 'left', 'below', 'above'];
    let best = { side, x: clamp(candidates[side].x, pad, width - w - pad), y: vy, score: Infinity };
    for (const [index, key] of order.entries()) {
      const c = candidates[key];
      if (c.x < pad || c.x + w > width - pad || c.y < top || c.y + h > height - pad) continue;
      let score = index * 900;
      for (const o of others) {
        const overlapX = Math.max(0, Math.min(c.x + w, o.r) - Math.max(c.x, o.l));
        const overlapY = Math.max(0, Math.min(c.y + h, o.b) - Math.max(c.y, o.t));
        score += overlapX * overlapY;
      }
      if (score < best.score) best = { ...c, score };
    }
    return best;
  }

  function placeCard({ side, x, y }) {
    card.style.left = `${Math.round(x)}px`;
    card.style.top = `${Math.round(y)}px`;
    card.dataset.side = side;
  }

  function aimFocus({ l, t, r, b }) {
    root.style.setProperty('--fx', `${clamp(((l + r) / 2 / width) * 100, 0, 100)}%`);
    root.style.setProperty('--fy', `${clamp(((t + b) / 2 / height) * 100, 0, 100)}%`);
  }

  function placeTip(hot, x, y) {
    const inner = hot.tip.firstElementChild;
    const w = inner.offsetWidth;
    const h = inner.offsetHeight;
    const l = clamp(x - w / 2, 12, width - 12 - w);
    const n = nav.offsetLeft;
    const overlapsNav = l + w > n - 8 && l < n + nav.offsetWidth + 8;
    const top = overlapsNav ? nav.offsetTop + nav.offsetHeight + 8 : 12;
    const below = y - 12 - h < top;
    const tipY = below ? clamp(y + 12, top, height - 12 - h) : y - 12 - h;
    hot.tip.toggleAttribute('data-below', below);
    hot.tip.style.setProperty('--lx', `${l - (x - w / 2)}px`);
    hot.tip.style.setProperty('--ly', `${tipY - y + (below ? 0 : h)}px`);
  }

  function projectHotspots() {
    for (const hot of hotspots) {
      projected.copy(hot.anchor).project(camera);
      const off =
        Math.abs(projected.x) > 1 || Math.abs(projected.y) > 1 || Math.abs(projected.z) > 1;
      const x = clamp(((projected.x + 1) * width) / 2, 12, width - 12);
      const y = clamp(((1 - projected.y) * height) / 2, 12, height - 12);
      hot.x = x;
      hot.el.style.transform = `translate3d(${x.toFixed(1)}px,${y.toFixed(1)}px,0)`;
      if (hot !== doorHot) hot.el.toggleAttribute('data-off', off);
      if (hot === hovered || hot.el === document.activeElement) placeTip(hot, x, y);
    }
    const doorRect = screenBounds(doorHot);
    let doorOff = true;
    if (doorRect) {
      const { l, t, r, b } = doorRect;
      const visible = Math.max(0, Math.min(r, width) - Math.max(l, 0));
      doorOff = visible < (r - l) / 2 || t > height || b < 0;
    }
    doorOff = width < 720 && doorOff && doorHot.el !== document.activeElement;
    doorHot.el.toggleAttribute('data-off', doorOff);
    root.toggleAttribute('data-dooroff', doorOff);
  }

  // ---------- 悬停、键盘与点击 ----------
  const raycaster = new THREE.Raycaster();
  const pointer = new THREE.Vector2();
  let hovered = null;
  let mobileHover = false;
  let downAt = null;

  function syncDoor() {
    const focused = document.activeElement;
    const open =
      hovered === doorHot || mobileHover || focused === doorHot.el || focused === mobileDoor;
    setDoor(open);
    root.toggleAttribute('data-door', open);
  }
  function setHovered(hot) {
    if (hovered === hot) return;
    hovered?.el.removeAttribute('data-hover');
    hovered = hot;
    hovered?.el.setAttribute('data-hover', '');
    if (hot) touchRoom();
    canvas.classList.toggle('is-pointing', Boolean(hot));
    syncDoor();
  }
  function quietHover() {
    if (!reduceMotion) root.setAttribute('data-quiet', '1');
    setHovered(null);
  }
  function pick(event) {
    const rect = canvas.getBoundingClientRect();
    pointer.set(
      ((event.clientX - rect.left) / rect.width) * 2 - 1,
      1 - ((event.clientY - rect.top) / rect.height) * 2,
    );
    raycaster.setFromCamera(pointer, camera);
    const hit = raycaster.intersectObjects(pickable, false)[0];
    return hit ? byId.get(hit.object.userData.id) : null;
  }

  for (const hot of hotspots) {
    hot.el.addEventListener('focus', () => {
      touchRoom();
      if (hot === doorHot) syncDoor();
    });
    if (hot !== doorHot) {
      hot.el.addEventListener('click', (event) => choose(hot, event.detail === 0));
    }
  }
  // blur 的同步发生在焦点转移完成后，避免把键盘焦点从一个入口移到另一个时关门。
  for (const link of [doorHot.el, mobileDoor]) {
    link.addEventListener('blur', () => queueMicrotask(syncDoor));
  }
  mobileDoor.addEventListener('focus', () => {
    touchRoom();
    syncDoor();
  });
  mobileDoor.addEventListener('pointerenter', (event) => {
    if (event.pointerType !== 'mouse') return;
    mobileHover = true;
    touchRoom();
    syncDoor();
  });
  mobileDoor.addEventListener('pointerleave', () => {
    mobileHover = false;
    syncDoor();
  });

  canvas.addEventListener('pointerdown', (event) => {
    if (event.isPrimary && event.button === 0) {
      downAt = { x: event.clientX, y: event.clientY, dragged: false };
    } else if (!event.isPrimary && downAt) {
      downAt.dragged = true;
    }
  });
  canvas.addEventListener('pointermove', (event) => {
    if (downAt && Math.hypot(event.clientX - downAt.x, event.clientY - downAt.y) > 6) {
      downAt.dragged = true;
      interruptCamera();
    }
    if (event.pointerType !== 'mouse') return;
    if (downAt?.dragged) {
      setHovered(null);
    } else if (!root.hasAttribute('data-quiet') || !tween) {
      root.removeAttribute('data-quiet');
      setHovered(pick(event));
    }
  });
  canvas.addEventListener('pointerleave', () => setHovered(null));
  canvas.addEventListener('pointercancel', () => {
    downAt = null;
    setHovered(null);
  });
  canvas.addEventListener('pointerup', (event) => {
    if (!event.isPrimary || !downAt) return;
    const click =
      !downAt.dragged && Math.hypot(event.clientX - downAt.x, event.clientY - downAt.y) <= 6;
    downAt = null;
    if (!click) return;
    const hot = pick(event);
    if (hot === doorHot) doorHot.el.click();
    else if (hot) choose(hot);
    else closeCard();
  });
  canvas.addEventListener(
    'wheel',
    () => {
      interruptCamera();
      setHovered(null);
    },
    { passive: true },
  );

  // ---------- 镜头 ----------
  let tween = null;
  let arrived;
  const ease = (t) => 1 - Math.pow(1 - t, 3);
  function moveCamera(pos, target, duration = 1.1, onArrival) {
    arrived = undefined;
    tween = {
      from: camera.position.clone(),
      fromTarget: controls.target.clone(),
      to: pos.clone(),
      toTarget: target.clone(),
      start: performance.now(),
      duration: reduceMotion ? 0 : duration * 1000,
      onArrival,
    };
  }
  function interruptCamera() {
    if (!tween) return;
    arrived = tween.onArrival;
    tween = null;
  }
  // 每个物件在画板渲染图上的宽、高（占整张图的比例），取自画板的 geo 表。
  const BOARD_SIZE = {
    monitor: [0.1075, 0.1454],
    diary: [0.0491, 0.0259],
    shelf: [0.1373, 0.3755],
    laptop: [0.0904, 0.2304],
    standee: [0.0387, 0.118],
    keyboard: [0.0643, 0.0236],
    poster1: [0.0814, 0.0931],
    poster2: [0.0835, 0.0878],
    poster3: [0.0808, 0.0832],
    window: [0.1312, 0.266],
  };
  // 画板放大时不会把渲染图的边露出来。这里对应的做法：相机不离开渲染图那个机位的视锥，
  // 这样推近后朝哪边看都还在渲染图看得到的范围里，不会露出房间外面。
  function keepInside(pos) {
    pos.applyMatrix4(reference.matrixWorldInverse);
    const limitY = -pos.z * tanHalfFov;
    const limitX = limitY * 1.6;
    pos.x = clamp(pos.x, -limitX, limitX);
    pos.y = clamp(pos.y, -limitY, limitY);
    return pos.applyMatrix4(reference.matrixWorld);
  }
  function focusOn(hot, onArrival) {
    framingCamera.position.copy(home.pos);
    framingCamera.lookAt(home.target);
    framingCamera.updateMatrixWorld();
    const a0 = screenBounds(hot, framingCamera);
    // 放大多少照画板算：用物件在画板渲染图上的宽高（渲染图铺满窗口时的像素），这样和画板放得一样大。
    const boardSize = BOARD_SIZE[hot.id];
    const boardWidth = Math.max(width, height * 1.6);
    const boardScale = boardWidth * (boardWidth > width * 1.25 ? 1 : desktopOverscan);
    const ow = boardSize ? boardSize[0] * boardScale : a0.r - a0.l;
    const oh = boardSize ? (boardSize[1] * boardScale) / 1.6 : a0.b - a0.t;
    const center = hot.bounds.getCenter(new THREE.Vector3());
    const forward = framingCamera.getWorldDirection(new THREE.Vector3());
    const right = new THREE.Vector3().setFromMatrixColumn(framingCamera.matrixWorld, 0);
    const up = new THREE.Vector3().setFromMatrixColumn(framingCamera.matrixWorld, 1);
    const d0 = center.clone().sub(home.pos).dot(forward);
    const ty = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
    const tx = ty * camera.aspect;
    const sheet = width < 720;
    const top = 72;
    const vh = Math.max(140, height - card.offsetHeight - 16 - top);
    const scale = sheet
      ? clamp(Math.min((0.62 * width) / ow, (0.62 * vh) / oh), 1.2, 2)
      : clamp(0.34 / Math.max(ow / width, oh / height), 1.35, 2.3);
    const d = d0 / scale;
    const y = sheet ? top + vh / 2 : height * 0.48;
    const prefersLeft = (a0.l + a0.r) / 2 > width * 0.55;

    const frame = (flip) => {
      const cardLeft = prefersLeft !== flip;
      const x = sheet ? width / 2 : width * (cardLeft ? 0.62 : 0.38);
      const nx = (2 * x) / width - 1;
      const ny = 1 - (2 * y) / height;
      const pos = keepInside(
        center
          .clone()
          .addScaledVector(forward, -d)
          .addScaledVector(right, -nx * d * tx)
          .addScaledVector(up, -ny * d * ty),
      );
      const target = pos
        .clone()
        .addScaledVector(forward, clamp(d, controls.minDistance, controls.maxDistance));
      framingCamera.position.copy(pos);
      framingCamera.lookAt(target);
      framingCamera.updateMatrixWorld();
      const bounds = screenBounds(hot, framingCamera);
      return { pos, target, bounds, placement: cardPlacement(hot, bounds, framingCamera) };
    };

    let view = frame(false);
    const mid = (view.bounds.l + view.bounds.r) / 2;
    const { side } = view.placement;
    if ((side === 'left' && mid < width / 2) || (side === 'right' && mid > width / 2)) {
      const flipped = frame(true);
      if (flipped.placement.side === side) view = flipped;
    }
    placeCard(view.placement);
    aimFocus(view.bounds);
    moveCamera(view.pos, view.target, 1.1, onArrival);
  }

  // 窄屏保留桌面机位和俯角，只水平转向书桌。
  function setHome() {
    home.pos.copy(desktopPosition);
    const direction = home.target.copy(desktopTarget).sub(home.pos);
    if (width < 720 || width < height * 1.1) {
      const deskDirection = screen.getWorldPosition(new THREE.Vector3()).sub(home.pos);
      const yaw =
        Math.atan2(deskDirection.x, deskDirection.z) - Math.atan2(direction.x, direction.z);
      direction.applyAxisAngle(camera.up, yaw);
    }
    home.target.setLength(controls.maxDistance).add(home.pos);
  }

  function startIntro() {
    needsRender = true;
    renderer.shadowMap.needsUpdate = true;
    stage.setAttribute('data-loaded', '1');
    navWrap.setAttribute('data-go', '1');
    if (touched) return;
    moveCamera(home.pos, home.target, 1.8);
    if (!reduceMotion && seen.size === 0) {
      glintTimer = setTimeout(() => {
        if (!touched) flash();
      }, 2500);
    }
  }

  // ---------- 氛围层 ----------
  const ambient = stage.querySelector('[data-amb]').content.firstElementChild.cloneNode(true);
  stage.querySelector('.rm-vig').before(ambient);
  const crack = ambient.querySelector('.rm-crack');
  const crackLines = [...crack.querySelectorAll('polyline')];
  const crackEllipses = [...crack.querySelectorAll('ellipse')];
  const doorlight = ambient.querySelector('.rm-doorlight');

  // 用画板渲染用的机位反投影星星和浮尘的百分比坐标。
  const reference = new THREE.PerspectiveCamera(desktopFov, 1.6);
  reference.position.copy(desktopPosition);
  reference.lookAt(desktopTarget);
  reference.updateMatrixWorld();
  const referenceFocal = (450 * desktopOverscan) / tanHalfFov;
  const referenceRay = new THREE.Ray();
  function boardPoint(x, y, plane) {
    projected.set(x / 50 - 1, 1 - y / 50, 0.5).unproject(reference);
    referenceRay.set(reference.position, projected.sub(reference.position).normalize());
    return referenceRay.intersectPlane(plane, new THREE.Vector3());
  }
  function ambientAnchor(el, point) {
    const depth = -projected.copy(point).applyMatrix4(reference.matrixWorldInverse).z;
    return { el, point, referenceRatio: depth / referenceFocal };
  }

  const doorPoint = (x, y, z = 0.058) => doorway.localToWorld(new THREE.Vector3(x, y, z));
  const doorTop = 2.0335;
  const doorBottom = 0.006;
  const doorEdge = 0.436;
  const doorCenter = doorPoint(0, (doorTop + doorBottom) / 2);
  const doorCorners = [
    doorPoint(doorEdge, doorTop),
    doorPoint(-doorEdge, doorTop),
    doorPoint(-doorEdge, doorBottom),
    doorPoint(doorEdge, doorBottom),
  ];
  const floorPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0));
  const glowPoints = [
    screen.getWorldPosition(new THREE.Vector3()),
    termScreen.getWorldPosition(new THREE.Vector3()),
    lampHead.position.clone(),
    lampLight.target.position.clone().setY(deskTop.position.y + 0.03),
    tower.position.clone().add(new THREE.Vector3(0, -0.1, 0.25)),
    doorCenter,
    boardPoint(23, 78, floorPlane),
  ];
  const ambientAnchors = Array.from(ambient.querySelectorAll('.rm-glow'), (el, i) =>
    ambientAnchor(el, glowPoints[i]),
  );

  const rnd = (i, k) => {
    const x = Math.sin(i * 127.1 + k * 311.7) * 43758.5453;
    return x - Math.floor(x);
  };
  const glass = new THREE.Plane(new THREE.Vector3(1, 0, 0), -sky.position.x);
  const stars = [
    [24.3, 26.1],
    [26.4, 28.9],
    [27.4, 25],
    [25, 32.8],
    [32.3, 26.1],
    [32.6, 32.8],
    [24.3, 37.8],
    [30.2, 35.6],
    [28.6, 30.6],
  ];
  stars.forEach(([x, y], i) => {
    const el = document.createElement('i');
    el.className = 'rm-star';
    el.style.setProperty('--dur', `${(2.6 + rnd(i, 1) * 3.4).toFixed(1)}s`);
    el.style.setProperty('--dl', `-${(rnd(i, 2) * 6).toFixed(1)}s`);
    crack.before(el);
    ambientAnchors.push(ambientAnchor(el, boardPoint(x, y, glass)));
  });

  const doorwayLightPlane = new THREE.Plane().setFromNormalAndCoplanarPoint(
    new THREE.Vector3(1, 0, 0),
    doorPoint(0, 1, 0.24),
  );
  const floorLightPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), -0.05);
  for (let i = 0; i < 14; i++) {
    const inDoor = i < 8;
    const x = Number((inDoor ? 8.8 + rnd(i, 3) * 7.6 : 10 + rnd(i, 3) * 17).toFixed(1));
    const y = Number((inDoor ? 38 + rnd(i, 4) * 36 : 72 + rnd(i, 4) * 8).toFixed(1));
    const el = document.createElement('i');
    el.className = 'rm-dust';
    el.style.setProperty('--s', `${(1.4 + rnd(i, 5) * 2.2).toFixed(1)}px`);
    el.style.setProperty('--o', (0.35 + rnd(i, 6) * 0.5).toFixed(2));
    el.style.setProperty('--dx', `${Math.round(8 + rnd(i, 7) * 26)}px`);
    el.style.setProperty('--dy', `${Math.round(-18 - rnd(i, 8) * 40)}px`);
    el.style.setProperty('--dur', `${Math.round(7 + rnd(i, 9) * 8)}s`);
    el.style.setProperty('--dl', `-${(rnd(i, 10) * 14).toFixed(1)}s`);
    doorlight.append(el);
    ambientAnchors.push(
      ambientAnchor(el, boardPoint(x, y, inDoor ? doorwayLightPlane : floorLightPlane)),
    );
  }

  const crackAnchor = ambientAnchor(crack, doorCenter);
  const ellipseAnchors = [
    ambientAnchor(crackEllipses[0], doorPoint(0, doorBottom)),
    ambientAnchor(crackEllipses[1], doorPoint(0, doorTop)),
  ];
  const lastAmbientView = new THREE.Matrix4();
  let ambientWidth;
  let ambientHeight;

  function ambientPoint(point) {
    projected.copy(point).applyMatrix4(camera.matrixWorldInverse);
    const depth = -projected.z;
    if (depth <= camera.near) return null;
    projected.applyMatrix4(camera.projectionMatrix);
    return { x: ((projected.x + 1) * width) / 2, y: ((1 - projected.y) * height) / 2, depth };
  }

  function projectAmbient() {
    if (
      ambientWidth === width &&
      ambientHeight === height &&
      lastAmbientView.equals(camera.matrixWorld)
    )
      return;
    if (ambientWidth !== width || ambientHeight !== height) {
      crack.setAttribute('viewBox', `0 0 ${width} ${height}`);
      ambientWidth = width;
      ambientHeight = height;
    }
    lastAmbientView.copy(camera.matrixWorld);
    const focal = (camera.projectionMatrix.elements[5] * height) / 2;
    for (const { el, point, referenceRatio } of ambientAnchors) {
      const p = ambientPoint(point);
      el.style.visibility = p ? '' : 'hidden';
      if (!p) continue;
      el.style.left = `${p.x}px`;
      el.style.top = `${p.y}px`;
      el.style.setProperty('--scale', (focal * referenceRatio) / p.depth);
    }

    const corners = doorCorners.map(ambientPoint);
    crack.style.visibility = corners.every(Boolean) ? '' : 'hidden';
    if (crack.style.visibility) return;
    const crackScale = (focal * crackAnchor.referenceRatio) / ambientPoint(doorCenter).depth;
    crack.style.setProperty('--scale', crackScale);
    const points = corners.map(({ x, y }) => `${x},${y}`).join(' ');
    crackLines.forEach((line, i) => {
      line.setAttribute('points', points);
      line.setAttribute('stroke-width', (i === 0 ? 8 : 1.6) * crackScale);
    });
    ellipseAnchors.forEach(({ el, point, referenceRatio }, i) => {
      const p = ambientPoint(point);
      const scale = (focal * referenceRatio) / p.depth;
      const [left, right] = i === 0 ? [corners[2], corners[3]] : [corners[1], corners[0]];
      const angle = THREE.MathUtils.radToDeg(Math.atan2(right.y - left.y, right.x - left.x));
      el.setAttribute('cx', p.x);
      el.setAttribute('cy', p.y);
      el.setAttribute('rx', (i === 0 ? 70 : 66) * scale);
      el.setAttribute('ry', (i === 0 ? 7 : 5) * scale);
      el.setAttribute('transform', `rotate(${angle} ${p.x} ${p.y})`);
    });
  }

  const resize = () => {
    const w = stage.clientWidth;
    const h = stage.clientHeight;
    if (w === width && h === height) return;
    const first = width === undefined;
    const savedPosition = returnView?.pos ?? tween?.to ?? camera.position;
    const savedTarget = returnView?.target ?? tween?.toTarget ?? controls.target;
    const wasHome =
      !first &&
      savedPosition.distanceToSquared(home.pos) < 1e-6 &&
      savedTarget.distanceToSquared(home.target) < 1e-6;
    const previousTarget = home.target.clone();
    width = w;
    height = h;
    needsRender = true;
    renderer.setSize(width, height, false);
    camera.aspect = width / height;
    const cover = Math.max(1, camera.aspect / 1.6) * desktopOverscan;
    camera.fov = THREE.MathUtils.radToDeg(2 * Math.atan(tanHalfFov / cover));
    camera.updateProjectionMatrix();
    framingCamera.projectionMatrix.copy(camera.projectionMatrix);
    setHome();
    if (wasHome && !home.target.equals(previousTarget)) {
      if (returnView) returnView.target.copy(home.target);
      if (!active) {
        if (tween) moveCamera(home.pos, home.target, 1.1, tween.onArrival);
        else controls.target.copy(home.target);
      }
    }
    if (active) closeCard();
    if (first) {
      controls.target.copy(home.target);
      camera.position.copy(home.pos);
      // 进场和旧版一样：镜头从后上方推进到默认机位。相机和注视点一起平移，不会被最远距离卡住。
      if (!reduceMotion) {
        const back = home.pos.clone().sub(home.target).normalize().multiplyScalar(1.5);
        back.y += 0.5;
        camera.position.add(back);
        controls.target.add(back);
      }
      controls.update();
    }
    bubbleTo(currentLink);
  };
  root.setAttribute('data-js', '1');
  root.toggleAttribute('data-reduced', reduceMotion);
  resize();
  new ResizeObserver(resize).observe(stage);

  canvas.addEventListener('webglcontextlost', () => {
    renderer.setAnimationLoop(null);
    root.removeAttribute('data-js');
    ambient.remove();
    touchRoom();
    clearTimeout(leaveTimer);
    card.hidden = true;
    root.classList.add('no-webgl');
  });

  let caretOn = true;
  let lastCaret = 0;
  renderer.setAnimationLoop((now) => {
    if (tween) {
      const { from, fromTarget, to, toTarget, start, duration, onArrival } = tween;
      const k = duration ? clamp((now - start) / duration, 0, 1) : 1;
      const e = ease(k);
      camera.position.lerpVectors(from, to, e);
      controls.target.lerpVectors(fromTarget, toTarget, e);
      if (k === 1) {
        tween = null;
        arrived = onArrival;
      }
    }
    controls.update();
    if (!reduceMotion && now - lastCaret > 550) {
      caretOn = !caretOn;
      drawTerm(caretOn);
      lastCaret = now;
      needsRender = true;
    }
    const doorChanged = updateDoor(now);
    if (needsRender || cameraChanged || doorChanged) {
      renderer.render(scene, camera);
      projectAmbient();
      needsRender = false;
    }
    projectHotspots();
    if (arrived) {
      const finish = arrived;
      arrived = undefined;
      finish();
    } else if (cameraChanged && active && !card.hasAttribute('data-pending')) {
      const bounds = screenBounds(active);
      if (bounds) {
        placeCard(cardPlacement(active, bounds, camera));
        aimFocus(bounds);
      }
    }
    cameraChanged = false;
  });
}

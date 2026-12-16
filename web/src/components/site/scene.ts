import * as THREE from "three";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";

export type Beat = {
  price: number;
  ratio: number | null;
  box: number;
  topUp: number;
  coins: number;
  split: number;
  alarm: number;
  shift: number;
  cam: [number, number, number, number, number, number];
};

export const BEATS: Beat[] = [
  { price: 600, ratio: 180, box: 1, topUp: 0, coins: 1, split: 0, alarm: 0, shift: 1, cam: [0.8, 3.3, 10.6, 0, 1.9, 0] },
  { price: 600, ratio: null, box: 0, topUp: 0, coins: 0, split: 0, alarm: 0, shift: 1, cam: [-2.7, 1.95, 1.7, -3.55, 0.5, -1.75] },
  { price: 600, ratio: null, box: 1, topUp: 0, coins: 0, split: 0, alarm: 0, shift: -1, cam: [-0.9, 2.9, 4.5, -1.95, 1.5, 0] },
  { price: 600, ratio: 180, box: 1, topUp: 0, coins: 1, split: 0, alarm: 0, shift: 1, cam: [1.0, 2.8, 4.5, 1.95, 1.5, 0] },
  { price: 500, ratio: 150, box: 1, topUp: 0, coins: 1, split: 0, alarm: 1, shift: -1, cam: [-1.2, 2.5, 5.2, 1.4, 1.35, -1.4] },
  { price: 500, ratio: 160, box: 1, topUp: 1, coins: 1, split: 0, alarm: 0, shift: 1, cam: [-3.3, 2.8, 4.6, -1.95, 1.5, 0] },
  { price: 470, ratio: 150.4, box: 1, topUp: 1, coins: 0, split: 1, alarm: 1, shift: 0, cam: [0.2, 4.6, 9.4, 0, 0.35, 1.0] },
];

const INK = 0x121318;
const TIDE = 0x25b0bc;
const CORAL = 0xe95678;
const BRASS = 0xc99a6c;
const CALL_LINE = 153;
const BEAM_Y = 3.05;
const ARM = 1.95;
const CHAIN = 1.35;

const smooth = (t: number) => t * t * (3 - 2 * t);
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;

function canvasTexture(w: number, h: number, draw: (ctx: CanvasRenderingContext2D) => void) {
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  const ctx = c.getContext("2d")!;
  draw(ctx);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  return { tex, ctx, canvas: c };
}

function fretPath(ctx: CanvasRenderingContext2D, x: number, y: number, s: number) {
  const k = s / 48;
  const pts = [
    [6, 42], [6, 6], [42, 6], [42, 36], [14, 36], [14, 14], [34, 14], [34, 28], [22, 28], [22, 22], [28, 22],
  ];
  ctx.beginPath();
  pts.forEach(([px, py], i) => (i ? ctx.lineTo(x + px * k, y + py * k) : ctx.moveTo(x + px * k, y + py * k)));
}

function sealTexture() {
  return canvasTexture(256, 256, (ctx) => {
    const g = ctx.createRadialGradient(128, 118, 20, 128, 128, 128);
    g.addColorStop(0, "#f3a27e");
    g.addColorStop(0.75, "#d9785a");
    g.addColorStop(1, "#a85440");
    ctx.fillStyle = g;
    ctx.beginPath();
    for (let i = 0; i <= 40; i++) {
      const a = (i / 40) * Math.PI * 2;
      const r = 118 + Math.sin(i * 2.7) * 6;
      ctx.lineTo(128 + Math.cos(a) * r, 128 + Math.sin(a) * r);
    }
    ctx.fill();
    ctx.strokeStyle = "rgba(90,35,25,0.75)";
    ctx.lineWidth = 11;
    ctx.lineCap = "square";
    fretPath(ctx, 58, 58, 140);
    ctx.stroke();
  }).tex;
}

const GLYPHS: Array<(ctx: CanvasRenderingContext2D) => void> = [
  (c) => { c.strokeRect(70, 80, 116, 96); c.beginPath(); c.moveTo(70, 112); c.lineTo(186, 112); c.moveTo(70, 144); c.lineTo(186, 144); c.stroke(); c.beginPath(); c.arc(128, 128, 14, 0, 7); c.fill(); },
  (c) => { c.beginPath(); c.moveTo(70, 108); c.lineTo(186, 108); c.lineTo(172, 184); c.lineTo(84, 184); c.closePath(); c.moveTo(98, 108); c.lineTo(98, 86); c.lineTo(158, 86); c.lineTo(158, 108); c.stroke(); },
  (c) => { c.strokeRect(74, 70, 108, 46); c.beginPath(); c.moveTo(128, 96); c.lineTo(128, 186); c.moveTo(100, 158); c.lineTo(128, 186); c.lineTo(156, 158); c.stroke(); },
  (c) => { c.beginPath(); c.moveTo(82, 186); c.lineTo(82, 128); c.arc(128, 128, 46, Math.PI, 0); c.arc(122, 128, 26, 0, Math.PI * 1.1); c.stroke(); },
  (c) => { c.beginPath(); c.moveTo(86, 70); c.lineTo(170, 70); c.moveTo(86, 186); c.lineTo(170, 186); c.moveTo(94, 70); c.quadraticCurveTo(94, 120, 128, 128); c.quadraticCurveTo(94, 136, 94, 186); c.moveTo(162, 70); c.quadraticCurveTo(162, 120, 128, 128); c.quadraticCurveTo(162, 136, 162, 186); c.stroke(); },
  (c) => { c.strokeRect(66, 92, 70, 92); c.beginPath(); c.moveTo(160, 92); c.lineTo(190, 92); c.lineTo(190, 184); c.lineTo(160, 184); c.stroke(); c.setLineDash([10, 10]); c.beginPath(); c.moveTo(148, 70); c.lineTo(148, 200); c.stroke(); c.setLineDash([]); },
];

function numeral(ctx: CanvasRenderingContext2D, n: number, cx: number, y: number) {
  const bars = Math.floor(n / 5);
  const dots = n % 5;
  for (let i = 0; i < dots; i++) {
    ctx.beginPath();
    ctx.arc(cx - ((dots - 1) * 18) / 2 + i * 18, y, 6, 0, 7);
    ctx.fill();
  }
  for (let i = 0; i < bars; i++) ctx.fillRect(cx - 34, y + 14 + i * 14, 68, 8);
}

function leafTexture(i: number) {
  return canvasTexture(256, 384, (ctx) => {
    const g = ctx.createLinearGradient(0, 0, 256, 0);
    g.addColorStop(0, i % 2 ? "#e6d6bf" : "#efe2cd");
    g.addColorStop(1, i % 2 ? "#d8c6ac" : "#e4d3bb");
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 256, 384);
    for (let k = 0; k < 900; k++) {
      ctx.fillStyle = `rgba(120,90,60,${Math.random() * 0.05})`;
      ctx.fillRect(Math.random() * 256, Math.random() * 384, Math.random() * 30, 1);
    }
    ctx.strokeStyle = "#7a2f2a";
    ctx.lineWidth = 3;
    ctx.strokeRect(14, 14, 228, 356);
    ctx.fillStyle = "#2a1f1a";
    numeral(ctx, i + 1, 128, 52);
    ctx.save();
    ctx.translate(0, 80);
    ctx.strokeStyle = ["#b4532f", "#b4532f", "#1d7f87", "#c2364f", "#1d7f87", "#c2364f"][i];
    ctx.fillStyle = ctx.strokeStyle;
    ctx.lineWidth = 12;
    ctx.lineCap = "square";
    GLYPHS[i](ctx);
    ctx.restore();
    ctx.fillStyle = "#2a1f1a";
    ctx.font = "700 26px Panchang, sans-serif";
    ctx.textAlign = "center";
    ctx.fillText(["PACT", "PLEDGE", "DRAW", "CALL", "CURE", "SEIZE"][i], 128, 340);
  }).tex;
}

function stoneTexture(seed: number) {
  return canvasTexture(512, 512, (ctx) => {
    ctx.fillStyle = "#1a1b22";
    ctx.fillRect(0, 0, 512, 512);
    let s = seed;
    const rnd = () => ((s = (s * 16807) % 2147483647) / 2147483647);
    for (let i = 0; i < 2600; i++) {
      const v = 18 + rnd() * 22;
      ctx.fillStyle = `rgba(${v + 6},${v + 6},${v + 14},${0.35 * rnd()})`;
      ctx.beginPath();
      ctx.arc(rnd() * 512, rnd() * 512, rnd() * 3.2, 0, 7);
      ctx.fill();
    }
    ctx.strokeStyle = "rgba(255,255,255,0.025)";
    for (let i = 0; i < 14; i++) {
      ctx.beginPath();
      ctx.moveTo(rnd() * 512, 0);
      ctx.bezierCurveTo(rnd() * 512, 170, rnd() * 512, 340, rnd() * 512, 512);
      ctx.stroke();
    }
  }).tex;
}

export type SceneHandle = { setProgress: (p: number) => void; dispose: () => void };

export function createScene(canvas: HTMLCanvasElement, opts: { mobile: boolean }): SceneHandle {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: "high-performance" });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, opts.mobile ? 1.5 : 2));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;
  renderer.outputColorSpace = THREE.SRGBColorSpace;

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(INK);
  scene.fog = new THREE.Fog(INK, 10, 22);
  const pmrem = new THREE.PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
  scene.environmentIntensity = 0.32;

  const camera = new THREE.PerspectiveCamera(32, 1, 0.1, 60);
  const target = new THREE.Vector3();

  scene.add(new THREE.HemisphereLight(0x3a3d52, 0x0b0b0f, 0.35));
  const lamp = new THREE.SpotLight(0xffd6b8, 210, 16, 0.6, 0.5, 1.6);
  lamp.position.set(0.3, 7.2, 1.6);
  lamp.target.position.set(0, 0.8, 0);
  lamp.castShadow = true;
  lamp.shadow.mapSize.set(opts.mobile ? 1024 : 2048, opts.mobile ? 1024 : 2048);
  lamp.shadow.bias = -0.0004;
  lamp.shadow.radius = 6;
  scene.add(lamp, lamp.target);
  const rim = new THREE.DirectionalLight(0x6f7cff, 0.35);
  rim.position.set(-6, 4, -6);
  scene.add(rim);
  const alarm = new THREE.PointLight(CORAL, 0, 9, 1.4);
  alarm.position.set(2.2, 2.4, 1.6);
  scene.add(alarm);
  const calm = new THREE.PointLight(TIDE, 0, 8, 1.6);
  calm.position.set(-2.2, 2.2, 1.8);
  scene.add(calm);

  const stoneMap = stoneTexture(7);
  stoneMap.wrapS = stoneMap.wrapT = THREE.RepeatWrapping;
  stoneMap.repeat.set(3, 2);
  const table = new THREE.Mesh(
    new THREE.BoxGeometry(16, 0.5, 10),
    new THREE.MeshPhysicalMaterial({ map: stoneMap, color: 0x8e90a4, roughness: 0.42, metalness: 0.1, clearcoat: 0.55, clearcoatRoughness: 0.35 }),
  );
  table.position.y = -0.25;
  table.receiveShadow = true;
  scene.add(table);

  const stone = new THREE.MeshStandardMaterial({ map: stoneTexture(31), color: 0xb7b2c4, roughness: 0.78, metalness: 0.05 });
  const brass = new THREE.MeshStandardMaterial({ color: BRASS, metalness: 1, roughness: 0.28 });
  const darkBrass = new THREE.MeshStandardMaterial({ color: 0x8c6644, metalness: 1, roughness: 0.4 });

  const steps = [
    [2.6, 0.28, 1.9],
    [2.0, 0.28, 1.45],
    [1.4, 0.28, 1.0],
  ];
  steps.forEach(([w, h, d], i) => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), stone);
    m.position.y = h / 2 + i * h;
    m.castShadow = m.receiveShadow = true;
    scene.add(m);
  });
  const post = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.1, BEAM_Y - 0.84, 24), brass);
  post.position.y = 0.84 + (BEAM_Y - 0.84) / 2;
  post.castShadow = true;
  scene.add(post);
  const finial = new THREE.Mesh(new THREE.ConeGeometry(0.11, 0.32, 4), brass);
  finial.position.y = BEAM_Y + 0.3;
  finial.rotation.y = Math.PI / 4;
  finial.castShadow = true;
  scene.add(finial);

  const beam = new THREE.Group();
  beam.position.y = BEAM_Y;
  scene.add(beam);
  const bar = new THREE.Mesh(new THREE.BoxGeometry(ARM * 2 + 0.2, 0.1, 0.12), brass);
  bar.castShadow = true;
  beam.add(bar);
  const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.16, 0.2, 32), darkBrass);
  hub.rotation.x = Math.PI / 2;
  beam.add(hub);
  const needle = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.7, 0.05), darkBrass);
  needle.position.y = 0.38;
  beam.add(needle);
  for (const s of [-1, 1]) {
    const knob = new THREE.Mesh(new THREE.SphereGeometry(0.085, 20, 16), brass);
    knob.position.x = s * (ARM + 0.08);
    beam.add(knob);
  }

  function makePan(side: number) {
    const g = new THREE.Group();
    const dish = new THREE.Mesh(new THREE.CylinderGeometry(0.8, 0.66, 0.09, 48), brass);
    dish.castShadow = dish.receiveShadow = true;
    g.add(dish);
    const chains: THREE.Mesh[] = [];
    for (let k = 0; k < 3; k++) {
      const a = (k / 3) * Math.PI * 2 + 0.3;
      const ax = Math.cos(a) * 0.7;
      const az = Math.sin(a) * 0.7;
      const len = Math.hypot(ax, CHAIN, az);
      const c = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, len, 6), darkBrass);
      c.position.set(ax / 2, CHAIN / 2, az / 2);
      c.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), new THREE.Vector3(-ax, CHAIN, -az).normalize());
      c.castShadow = true;
      g.add(c);
      chains.push(c);
    }
    scene.add(g);
    return { g, side };
  }
  const left = makePan(-1);
  const right = makePan(1);

  const obsidian = new THREE.MeshPhysicalMaterial({ color: 0x0d0e13, roughness: 0.12, metalness: 0.2, clearcoat: 1, clearcoatRoughness: 0.08 });
  const seal = new THREE.MeshStandardMaterial({ map: sealTexture(), roughness: 0.55, metalness: 0.05, transparent: true });

  function sealedBox(w: number, h: number, d: number, sealR: number) {
    const g = new THREE.Group();
    const box = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), obsidian);
    box.castShadow = box.receiveShadow = true;
    g.add(box);
    const band = new THREE.Mesh(new THREE.BoxGeometry(w + 0.012, 0.06, d + 0.012), brass);
    band.position.y = h * 0.18;
    g.add(band);
    const s = new THREE.Mesh(new THREE.CircleGeometry(sealR, 40), seal);
    s.position.set(0, h * 0.02, d / 2 + 0.008);
    g.add(s);
    return g;
  }
  const boxA = sealedBox(0.62, 0.52, 0.62, 0.17);
  const boxB = sealedBox(0.3, 0.52, 0.62, 0.11);
  const topUp = sealedBox(0.34, 0.3, 0.38, 0.1);
  [boxA, boxB, topUp].forEach((b) => scene.add(b));

  const coinMat = new THREE.MeshStandardMaterial({ color: TIDE, metalness: 0.85, roughness: 0.32, emissive: 0x0b3a3f, emissiveIntensity: 0.25 });
  const coinGeo = new THREE.CylinderGeometry(0.2, 0.2, 0.045, 40);
  const coins: THREE.Mesh[] = [];
  for (let i = 0; i < 10; i++) {
    const c = new THREE.Mesh(coinGeo, coinMat);
    c.castShadow = c.receiveShadow = true;
    scene.add(c);
    coins.push(c);
  }
  const coinSpots = coins.map((_, i) => {
    const stack = i < 6 ? 0 : 1;
    const n = stack ? i - 6 : i;
    return new THREE.Vector3(stack ? 0.22 : -0.2, 0.07 + n * 0.048, stack ? -0.18 : 0.12);
  });
  const coinJitter = coins.map((_, i) => [Math.sin(i * 3.1) * 0.012, Math.cos(i * 2.3) * 0.012, i * 0.7] as const);

  const tablet = canvasTexture(512, 640, () => {});
  const tabletMat = new THREE.MeshStandardMaterial({ map: tablet.tex, roughness: 0.7, metalness: 0.05 });
  const stele = new THREE.Mesh(new THREE.BoxGeometry(1.25, 1.56, 0.16), [stone, stone, stone, stone, tabletMat, stone]);
  stele.position.set(2.35, 0.78, -2.5);
  stele.rotation.y = -0.22;
  stele.castShadow = stele.receiveShadow = true;
  scene.add(stele);
  let drawnPrice = -1;
  let drawnShort: boolean | null = null;
  function drawTablet(price: number, short: boolean | null) {
    if (price === drawnPrice && short === drawnShort) return;
    drawnPrice = price;
    drawnShort = short;
    const ctx = tablet.ctx;
    ctx.fillStyle = "#15161c";
    ctx.fillRect(0, 0, 512, 640);
    ctx.strokeStyle = "#2e303e";
    ctx.lineWidth = 6;
    ctx.strokeRect(22, 22, 468, 596);
    ctx.fillStyle = "#8a8c9e";
    ctx.font = "600 30px Switzer, sans-serif";
    ctx.textAlign = "center";
    ctx.fillText("BNB / USD", 256, 110);
    ctx.fillStyle = price < 600 ? "#e95678" : "#fab795";
    ctx.font = "800 118px Panchang, sans-serif";
    ctx.fillText(`$${price}`, 256, 270);
    ctx.fillStyle = "#8a8c9e";
    ctx.font = "600 26px Switzer, sans-serif";
    ctx.fillText("PUBLIC BIT", 256, 400);
    ctx.font = "700 58px Panchang, sans-serif";
    ctx.fillStyle = short === null ? "#4a4c5e" : short ? "#e95678" : "#25b0bc";
    ctx.fillText(short === null ? "—" : short ? "SHORT" : "COVERED", 256, 490);
    tablet.tex.needsUpdate = true;
  }

  const codex = new THREE.Group();
  const leafW = 0.5;
  const fold = 0.62;
  const pts = Array.from({ length: 7 }, (_, i) => new THREE.Vector3(i * leafW * Math.cos(fold), 0, (i % 2) * -leafW * Math.sin(fold)));
  for (let i = 0; i < 6; i++) {
    const m = new THREE.Mesh(
      new THREE.PlaneGeometry(leafW, leafW * 1.5),
      new THREE.MeshStandardMaterial({ map: leafTexture(i), roughness: 0.85, side: THREE.DoubleSide }),
    );
    const a0 = pts[i];
    const a1 = pts[i + 1];
    m.position.set((a0.x + a1.x) / 2, leafW * 0.75 + 0.002, (a0.z + a1.z) / 2);
    m.rotation.y = -Math.atan2(a1.z - a0.z, a1.x - a0.x);
    m.castShadow = true;
    m.receiveShadow = true;
    codex.add(m);
  }
  codex.position.set(-4.25, 0, -1.45);
  codex.rotation.y = 0.28;
  scene.add(codex);

  function plaque(text: string, x: number, z: number) {
    const t = canvasTexture(512, 96, (ctx) => {
      ctx.clearRect(0, 0, 512, 96);
      ctx.fillStyle = "rgba(213,216,218,0.55)";
      ctx.font = "700 40px Panchang, sans-serif";
      ctx.textAlign = "center";
      ctx.fillText(text, 256, 62);
    }).tex;
    const m = new THREE.Mesh(new THREE.PlaneGeometry(1.8, 0.34), new THREE.MeshStandardMaterial({ map: t, transparent: true, roughness: 0.6 }));
    m.rotation.x = -Math.PI / 2;
    m.position.set(x, 0.003, z);
    scene.add(m);
  }
  plaque("LENDER", 2.3, 2.85);
  plaque("BORROWER", -2.4, 2.85);

  const shade = new THREE.Mesh(
    new THREE.ConeGeometry(0.75, 0.6, 48, 1, true),
    new THREE.MeshStandardMaterial({ color: 0x111216, metalness: 0.6, roughness: 0.4, side: THREE.DoubleSide }),
  );
  shade.position.set(0.3, 6.1, 1.6);
  scene.add(shade);
  const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.16, 20, 16), new THREE.MeshBasicMaterial({ color: 0xffe2c8 }));
  bulb.position.set(0.3, 5.85, 1.6);
  scene.add(bulb);

  let progress = 0;
  let shown = 0;
  let raf = 0;
  let running = true;
  const clock = new THREE.Clock();

  function state(p: number) {
    const x = Math.min(BEATS.length - 1, Math.max(0, p * (BEATS.length - 1)));
    const i = Math.min(BEATS.length - 2, Math.floor(x));
    const t = smooth(Math.min(1, Math.max(0, (x - i) * 1.25 - 0.1)));
    const a = BEATS[i];
    const b = BEATS[i + 1];
    const mix = (k: keyof Beat) => lerp(a[k] as number, b[k] as number, t);
    const ratioA = a.ratio ?? 260;
    const ratioB = b.ratio ?? 260;
    return {
      price: t < 0.5 ? a.price : b.price,
      short: (t < 0.5 ? a.ratio : b.ratio) === null ? null : (t < 0.5 ? a.ratio! : b.ratio!) < CALL_LINE,
      ratio: lerp(ratioA, ratioB, t),
      box: mix("box"),
      topUp: mix("topUp"),
      coins: mix("coins"),
      split: mix("split"),
      alarm: mix("alarm"),
      shift: mix("shift"),
      cam: a.cam.map((v, k) => lerp(v, b.cam[k], t)) as Beat["cam"],
    };
  }

  function resize() {
    const w = canvas.clientWidth;
    const h = canvas.clientHeight;
    if (canvas.width !== Math.floor(w * renderer.getPixelRatio()) || canvas.height !== Math.floor(h * renderer.getPixelRatio())) {
      renderer.setSize(w, h, false);
    }
    camera.aspect = w / h;
    camera.fov = w / h < 0.8 ? 46 : 32;
    camera.updateProjectionMatrix();
  }

  function frame() {
    if (!running) return;
    raf = requestAnimationFrame(frame);
    const time = clock.elapsedTime;
    const dt = Math.min(0.1, clock.getDelta());
    shown += (progress - shown) * (1 - Math.exp(-dt * 4.5));
    const s = state(shown);
    resize();

    const mobileShift = camera.aspect < 0.8 ? 1.4 : 0;
    camera.position.set(s.cam[0] * (mobileShift ? 0.7 : 1), s.cam[1] + mobileShift * 0.6, s.cam[2] + mobileShift * 2.6);
    target.set(s.cam[3] * (mobileShift ? 0.7 : 1), s.cam[4] + mobileShift * 0.3, s.cam[5]);
    camera.position.x += Math.sin(time * 0.21) * 0.06;
    camera.position.y += Math.sin(time * 0.17) * 0.04;
    camera.lookAt(target);
    const w = canvas.clientWidth;
    const h = canvas.clientHeight;
    if (camera.aspect < 0.8) camera.setViewOffset(w, h, 0, h * 0.16, w, h);
    else camera.setViewOffset(w, h, -s.shift * w * (shown < 0.08 ? 0.24 : 0.2), 0, w, h);

    const tilt = THREE.MathUtils.clamp((s.ratio - CALL_LINE) / 55, -1, 1) * 0.2 * Math.min(1, s.box * 1.2);
    const coinWeight = s.coins * (1 - s.split);
    const wobble = Math.sin(time * 1.3) * 0.006;
    beam.rotation.z = tilt * (1 - s.split) + wobble;

    const end = new THREE.Vector3();
    for (const pan of [left, right]) {
      end.set(pan.side * ARM, 0, 0).applyEuler(beam.rotation).add(beam.position);
      pan.g.position.set(end.x, end.y - CHAIN, end.z);
    }

    const lp = left.g.position;
    const drop = (v: number) => (1 - v) * 3.2;
    const sep = smooth(s.split);
    const arc = Math.sin(sep * Math.PI) * 0.9;
    const place = (o: THREE.Object3D, from: THREE.Vector3, to: THREE.Vector3, lift: number) => {
      o.position.set(lerp(from.x, to.x, sep), lerp(from.y, to.y, sep) + arc + lift, lerp(from.z, to.z, sep));
    };
    place(boxA, new THREE.Vector3(lp.x - 0.17, lp.y + 0.3, lp.z), new THREE.Vector3(2.3, 0.26, 2.0), drop(s.box));
    place(boxB, new THREE.Vector3(lp.x + 0.31, lp.y + 0.3, lp.z), new THREE.Vector3(-2.2, 0.26, 2.0), drop(s.box));
    place(topUp, new THREE.Vector3(lp.x + 0.1, lp.y + 0.2, lp.z - 0.42), new THREE.Vector3(-2.75, 0.15, 1.8), drop(s.topUp));
    boxA.rotation.y = sep * -0.35;
    boxB.rotation.y = sep * 0.3;
    topUp.rotation.y = sep * 0.6;
    topUp.visible = s.topUp > 0.01;
    [boxA, boxB].forEach((b) => (b.visible = s.box > 0.01));

    const rp = right.g.position;
    coins.forEach((c, i) => {
      const delay = i / coins.length;
      const v = THREE.MathUtils.clamp((coinWeight - delay * 0.6) / 0.4, 0, 1);
      const spot = coinSpots[i];
      c.position.set(rp.x + spot.x + coinJitter[i][0], rp.y + spot.y + (1 - smooth(v)) * 3, rp.z + spot.z + coinJitter[i][1]);
      c.rotation.y = coinJitter[i][2];
      c.visible = v > 0.01;
    });

    alarm.intensity = s.alarm * (24 + Math.sin(time * 4.2) * 8);
    calm.intensity = Math.max(0, 1 - s.alarm) * (s.ratio < 260 ? 6 : 0);
    drawTablet(s.price, s.short);
    renderer.render(scene, camera);
  }

  const onVis = () => {
    if (document.hidden) {
      running = false;
      cancelAnimationFrame(raf);
    } else if (!running) {
      running = true;
      frame();
    }
  };
  document.addEventListener("visibilitychange", onVis);
  frame();

  return {
    setProgress(p) {
      progress = p;
    },
    dispose() {
      running = false;
      cancelAnimationFrame(raf);
      document.removeEventListener("visibilitychange", onVis);
      renderer.dispose();
      pmrem.dispose();
    },
  };
}

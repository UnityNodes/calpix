export const BAYER = [
  0, 32, 8, 40, 2, 34, 10, 42, 48, 16, 56, 24, 50, 18, 58, 26, 12, 44, 4, 36, 14, 46, 6, 38, 60, 28, 52, 20, 62, 30, 54, 22, 3, 35,
  11, 43, 1, 33, 9, 41, 51, 19, 59, 27, 49, 17, 57, 25, 15, 47, 7, 39, 13, 45, 5, 37, 63, 31, 55, 23, 61, 29, 53, 21,
].map((v) => (v + 0.5) / 64);

export type Frame = { bit: 0 | 1; prices: number[]; step: number };

type Rgb = [number, number, number];
const INK: Rgb = [28, 30, 38];
const PEACH: Rgb = [250, 183, 149];
const CORAL: Rgb = [233, 86, 120];
const TIDE: Rgb = [37, 176, 188];
const DIM: Rgb = [70, 72, 92];

export function createDither(canvas: HTMLCanvasElement, cell: number, compact: boolean) {
  const out = canvas.getContext("2d")!;
  const src = document.createElement("canvas");
  const sctx = src.getContext("2d", { willReadFrequently: true })!;
  const glyph = document.createElement("canvas");
  const gctx = glyph.getContext("2d", { willReadFrequently: true })!;
  let w = 0;
  let h = 0;
  let img: ImageData;
  let shownBit = 0;
  let fromBit = 0;
  let mixStart = -1;
  let shownT = 0;
  let pointer = { x: -999, y: -999 };

  function resize() {
    const r = canvas.getBoundingClientRect();
    w = Math.max(40, Math.floor(r.width / cell));
    h = Math.max(30, Math.floor(r.height / cell));
    canvas.width = w;
    canvas.height = h;
    src.width = glyph.width = w;
    src.height = glyph.height = h;
    img = out.createImageData(w, h);
  }

  function glyphField(bit: number) {
    gctx.clearRect(0, 0, w, h);
    gctx.fillStyle = "#fff";
    const size = compact ? h * 0.78 : Math.min(h * 0.7, w * 0.4);
    gctx.font = `800 ${size}px Panchang, sans-serif`;
    gctx.textAlign = "center";
    gctx.textBaseline = "middle";
    gctx.fillText(String(bit), w * (compact ? 0.3 : 0.74), h * (compact ? 0.52 : 0.42));
    return gctx.getImageData(0, 0, w, h).data;
  }

  let glyph0: Uint8ClampedArray | null = null;
  let glyph1: Uint8ClampedArray | null = null;

  function chart(prices: number[], t: number) {
    sctx.clearRect(0, 0, w, h);
    const x0 = compact ? w * 0.5 : w * 0.56;
    const x1 = w * 0.96;
    const y0 = compact ? h * 0.35 : h * 0.7;
    const y1 = compact ? h * 0.85 : h * 0.82;
    const lo = 440;
    const hi = 620;
    const px = (i: number) => x0 + ((x1 - x0) * i) / (prices.length - 1);
    const py = (p: number) => y1 - ((p - lo) / (hi - lo)) * (y1 - y0);
    const n = Math.max(1, t * (prices.length - 1));
    const grad = sctx.createLinearGradient(0, y0, 0, y1);
    grad.addColorStop(0, "rgba(255,255,255,0.42)");
    grad.addColorStop(1, "rgba(255,255,255,0.04)");
    sctx.beginPath();
    sctx.moveTo(px(0), y1);
    for (let i = 0; i <= Math.floor(n); i++) sctx.lineTo(px(i), py(prices[i]));
    const f = n - Math.floor(n);
    const k = Math.floor(n);
    if (k < prices.length - 1) sctx.lineTo(px(k) + (px(k + 1) - px(k)) * f, py(prices[k] + (prices[k + 1] - prices[k]) * f));
    const endX = k < prices.length - 1 ? px(k) + (px(k + 1) - px(k)) * f : px(k);
    sctx.lineTo(endX, y1);
    sctx.closePath();
    sctx.fillStyle = grad;
    sctx.fill();
    sctx.fillStyle = "#fff";
    sctx.fillRect(endX - 0.5, y0 - 2, 1, y1 - y0 + 2);
    return sctx.getImageData(0, 0, w, h).data;
  }

  function hash(x: number, y: number, s: number) {
    let v = (x * 374761393 + y * 668265263 + s * 2147483647) | 0;
    v = Math.imul(v ^ (v >>> 13), 1274126177);
    return ((v ^ (v >>> 16)) >>> 0) / 4294967295;
  }

  function draw(frame: Frame, time: number) {
    if (!glyph0) {
      glyph0 = glyphField(0);
      glyph1 = glyphField(1);
    }
    if (frame.bit !== shownBit && mixStart < 0) {
      fromBit = shownBit;
      shownBit = frame.bit;
      mixStart = time;
    }
    const m = mixStart < 0 ? 1 : Math.min(1, (time - mixStart) / 650);
    if (m >= 1) mixStart = -1;
    const targetT = frame.step / 5;
    shownT += (targetT - shownT) * 0.08;
    const c = chart(frame.prices, shownT);
    const A = fromBit === 1 ? glyph1! : glyph0!;
    const B = shownBit === 1 ? glyph1! : glyph0!;
    const tone = shownBit === 1 ? CORAL : frame.step >= 2 ? TIDE : PEACH;
    const seed = Math.floor(time / 140);
    const d = img.data;
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const i = (y * w + x) * 4;
        const th = BAYER[(y & 7) * 8 + (x & 7)];
        const gA = A[i + 3] / 255;
        const gB = B[i + 3] / 255;
        const dissolve = hash(x, y, 7) < m ? gB : gA;
        const dx = x - pointer.x;
        const dy = y - pointer.y;
        const near = Math.max(0, 1 - Math.sqrt(dx * dx + dy * dy) / 18);
        const noise = hash(x, y, seed) * (0.18 + near * 0.5) * (y < h * 0.74 ? 1 : 0.2);
        const g = dissolve * (0.34 + 0.66 * (1 - y / h));
        const ch = c[i + 3] / 255;
        let col = INK;
        if (g > th) col = tone;
        else if (ch > th) col = PEACH;
        else if (noise > 0.15 + th * 0.85) col = DIM;
        d[i] = col[0];
        d[i + 1] = col[1];
        d[i + 2] = col[2];
        d[i + 3] = 255;
      }
    }
    out.putImageData(img, 0, 0);
  }

  function setPointer(clientX: number, clientY: number) {
    const r = canvas.getBoundingClientRect();
    pointer = { x: (clientX - r.left) / cell, y: (clientY - r.top) / cell };
  }

  function relayout() {
    resize();
    glyph0 = null;
    glyph1 = null;
  }

  resize();
  return { draw, setPointer, relayout };
}

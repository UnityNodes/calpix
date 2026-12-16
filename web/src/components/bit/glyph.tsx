"use client";

import { useEffect, useRef } from "react";
import { BAYER } from "@/components/site/bit/dither";

const TONES = {
  peach: [250, 183, 149],
  tide: [37, 176, 188],
  coral: [233, 86, 120],
  dim: [90, 92, 112],
  paper: [213, 216, 218],
} as const;

export type Tone = keyof typeof TONES;

type Props = {
  text: string;
  tone: Tone;
  cell?: number;
  className?: string;
  label?: string;
};

function hash(x: number, y: number) {
  let v = (x * 374761393 + y * 668265263) | 0;
  v = Math.imul(v ^ (v >>> 13), 1274126177);
  return ((v ^ (v >>> 16)) >>> 0) / 4294967295;
}

function field(w: number, h: number, text: string) {
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  const ctx = c.getContext("2d", { willReadFrequently: true })!;
  ctx.fillStyle = "#fff";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  let size = h * 1.28;
  ctx.font = `800 ${size}px Panchang, sans-serif`;
  const wide = ctx.measureText(text).width;
  if (wide > w * 0.94) size *= (w * 0.94) / wide;
  ctx.font = `800 ${size}px Panchang, sans-serif`;
  ctx.fillText(text, w / 2, h * 0.56);
  return ctx.getImageData(0, 0, w, h).data;
}

export function DitherGlyph({ text, tone, cell = 4, className, label }: Props) {
  const ref = useRef<HTMLCanvasElement>(null);
  const prev = useRef<{ text: string; tone: Tone } | null>(null);

  useEffect(() => {
    const canvas = ref.current;
    if (!canvas) return;
    let raf = 0;
    let cancelled = false;
    const run = async () => {
      await document.fonts.ready;
      if (cancelled) return;
      const r = canvas.getBoundingClientRect();
      const w = Math.max(8, Math.floor(r.width / cell));
      const h = Math.max(8, Math.floor(r.height / cell));
      canvas.width = w;
      canvas.height = h;
      const ctx = canvas.getContext("2d")!;
      const img = ctx.createImageData(w, h);
      const from = prev.current ? field(w, h, prev.current.text) : null;
      const fromTone = TONES[prev.current?.tone ?? tone];
      const to = field(w, h, text);
      const toTone = TONES[tone];
      prev.current = { text, tone };
      const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      const start = performance.now();
      const draw = (t: number) => {
        const m = !from || reduce ? 1 : Math.min(1, (t - start) / 600);
        const d = img.data;
        for (let y = 0; y < h; y++) {
          const shade = 0.36 + 0.64 * (1 - y / h);
          for (let x = 0; x < w; x++) {
            const i = (y * w + x) * 4;
            const useTo = hash(x, y) < m;
            const src = useTo ? to : from!;
            const g = (src[i + 3] / 255) * shade;
            const on = g > BAYER[(y & 7) * 8 + (x & 7)];
            const col = useTo ? toTone : fromTone;
            d[i] = col[0];
            d[i + 1] = col[1];
            d[i + 2] = col[2];
            d[i + 3] = on ? 255 : 0;
          }
        }
        ctx.putImageData(img, 0, 0);
        if (m < 1) raf = requestAnimationFrame(draw);
      };
      raf = requestAnimationFrame(draw);
    };
    run();
    return () => {
      cancelled = true;
      cancelAnimationFrame(raf);
    };
  }, [text, tone, cell]);

  return <canvas ref={ref} className={`[image-rendering:pixelated] ${className ?? ""}`} role="img" aria-label={label ?? text} />;
}

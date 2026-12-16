"use client";

import { useEffect, useRef } from "react";

export function BitField() {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const canvas = ref.current;
    if (!canvas) return;
    const cell = 5;
    const paint = () => {
      const w = Math.ceil(window.innerWidth / cell);
      const h = Math.ceil(window.innerHeight / cell);
      canvas.width = w;
      canvas.height = h;
      const ctx = canvas.getContext("2d")!;
      ctx.clearRect(0, 0, w, h);
      ctx.fillStyle = "rgb(70 72 92)";
      for (let y = 0; y < h; y += 4) {
        for (let x = 0; x < w; x += 4) {
          let v = (x * 374761393 + y * 668265263) | 0;
          v = Math.imul(v ^ (v >>> 13), 1274126177);
          if (((v ^ (v >>> 16)) >>> 0) % 100 < 22) ctx.fillRect(x, y, 1, 1);
        }
      }
    };
    paint();
    window.addEventListener("resize", paint);
    return () => window.removeEventListener("resize", paint);
  }, []);
  return <canvas ref={ref} className="pointer-events-none fixed inset-0 z-0 h-full w-full [image-rendering:pixelated]" aria-hidden="true" />;
}

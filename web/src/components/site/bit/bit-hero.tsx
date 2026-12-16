"use client";

import { ArrowRightIcon, ArrowUpRightIcon } from "@phosphor-icons/react";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { ADDR, EXPLORER } from "@/lib/config";
import { LEAVES } from "@/lib/proof";
import { createDither, type Frame } from "./dither";

const BITS: Array<0 | 1> = [0, 0, 0, 1, 0, 1];
const PRICES = [600, 600, 600, 500, 500, 470];
const LABEL = ["no check yet", "no check yet", "covered", "below the call line", "covered again", "liquidated"];

export function BitHero() {
  const canvas = useRef<HTMLCanvasElement>(null);
  const [step, setStep] = useState(0);
  const [auto, setAuto] = useState(true);
  const frame = useRef<Frame>({ bit: 0, prices: PRICES, step: 0 });
  useEffect(() => {
    frame.current = { bit: BITS[step], prices: PRICES, step };
  }, [step]);

  useEffect(() => {
    const el = canvas.current;
    if (!el) return;
    let raf = 0;
    let api: ReturnType<typeof createDither> | null = null;
    const start = () => {
      const compact = window.innerWidth < 768;
      api = createDither(el, compact ? 4 : 5, compact);
      const loop = (t: number) => {
        api!.draw(frame.current, t);
        raf = requestAnimationFrame(loop);
      };
      raf = requestAnimationFrame(loop);
    };
    document.fonts.ready.then(start);
    const onResize = () => api?.relayout();
    const onMove = (e: PointerEvent) => api?.setPointer(e.clientX, e.clientY);
    window.addEventListener("resize", onResize);
    window.addEventListener("pointermove", onMove);
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener("resize", onResize);
      window.removeEventListener("pointermove", onMove);
    };
  }, []);

  useEffect(() => {
    if (!auto || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const id = window.setInterval(() => setStep((s) => (s + 1) % 6), 3200);
    return () => window.clearInterval(id);
  }, [auto]);

  const leaf = LEAVES[step];
  const bit = BITS[step];

  return (
    <section className="relative flex min-h-svh flex-col overflow-hidden pt-24">
      <div className="relative mx-auto flex w-full max-w-[90rem] flex-1 flex-col px-6 md:static md:px-12">
        <div className="relative z-10 max-w-[40rem] pt-[4vh] md:pt-[8vh]">
          <p className="font-mono text-[11px] tracking-[0.28em] text-dim uppercase">Confidential collateral escrow · BNB Chain</p>
          <h1 className="font-display mt-6 text-[clamp(2.3rem,5.6vw,5.4rem)] leading-[0.92] font-extrabold uppercase">
            The chain learns
            <br />
            <span className="text-peach">one bit.</span>
          </h1>
          <p className="mt-7 max-w-[44ch] text-[17px] leading-relaxed text-paper/75">
            Loan, collateral and every ratio stay encrypted with Zama FHE. When anyone checks the loan, the only thing made public
            is whether it fell below the line.
          </p>
          <div className="mt-9 flex flex-wrap gap-3">
            <Link href="/app" className="cx-btn cx-btn-solid">
              Open the app <ArrowRightIcon size={16} weight="bold" />
            </Link>
            <a href={`${EXPLORER}/address/${ADDR.escrow}`} target="_blank" rel="noreferrer" className="cx-btn bg-ink/70">
              Contract on BscScan
            </a>
          </div>
        </div>

        <canvas
          ref={canvas}
          className="mt-6 h-[30svh] w-full [image-rendering:pixelated] md:absolute md:inset-0 md:mt-0 md:h-full"
          aria-hidden="true"
        />
        <div className="relative z-10 mt-auto pb-8">
          <div className="mb-4 flex flex-wrap items-end justify-between gap-4">
            <div className="max-w-[46ch] bg-ink/80 p-4 md:p-5">
              <p className="font-mono text-[10px] tracking-[0.2em] text-dim uppercase">
                Step {leaf.n} · {leaf.title} · BNB ${PRICES[step]}
              </p>
              <p className="mt-2 text-paper/90">{leaf.publicSees}</p>
              <div className="mt-2 flex flex-wrap gap-x-3">
                {leaf.txs.map((t) => (
                  <a
                    key={t.hash}
                    href={`${EXPLORER}/tx/${t.hash}`}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1 font-mono text-[11px] text-dim hover:text-paper"
                  >
                    {t.label} {t.hash.slice(0, 8)} <ArrowUpRightIcon size={10} />
                  </a>
                ))}
              </div>
            </div>
            <p className="bg-ink/80 px-3 py-2 font-mono text-[12px] text-dim" aria-live="polite">
              public bit = <span className={bit ? "text-coral" : "text-tide"}>{bit}</span> · {LABEL[step]}
            </p>
          </div>
          <div className="grid grid-cols-6 border border-crease bg-ink/85" role="tablist" aria-label="Steps of agreement #2">
            {LEAVES.map((l, i) => (
              <button
                key={l.key}
                role="tab"
                aria-selected={i === step}
                onClick={() => {
                  setAuto(false);
                  setStep(i);
                }}
                className={`relative border-r border-crease px-2 py-3 text-left last:border-r-0 md:px-4 ${i === step ? "bg-leaf" : "hover:bg-leaf/60"}`}
              >
                <span className={`absolute inset-x-0 top-0 h-0.5 ${i === step ? (BITS[i] ? "bg-coral" : "bg-peach") : "bg-transparent"}`} />
                <span className="block font-mono text-[13px] text-dim md:text-[10px]">0{l.n}</span>
                <span className="font-display hidden truncate text-sm font-bold uppercase md:block">{l.title}</span>
              </button>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}

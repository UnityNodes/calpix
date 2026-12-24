"use client";

import { ArrowRightIcon, ArrowUpRightIcon } from "@phosphor-icons/react";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { EXPLORER } from "@/lib/config";
import { DEMO_VIDEO, clock } from "@/lib/demo";
import { LEAVES, RUN } from "@/lib/proof";
import { createDither, type Frame } from "./dither";

const BITS: Array<0 | 1> = [0, 0, 0, 1, 0, 1];
const PRICES = [600, 600, 600, 500, 500, 470];
const LABEL = ["nothing published", "nothing published", "check ran, answer kept private", "published: below the call line", "published: covered again", "published: liquidated"];
const TONE = { peach: "text-peach", tide: "text-tide", coral: "text-coral" } as const;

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
    let gone = false;
    const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const start = () => {
      if (gone) return;
      const compact = window.innerWidth < 1024;
      api = createDither(el, compact ? 4 : 5, compact);
      const loop = (t: number) => {
        api!.draw(frame.current, still ? 0 : t);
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
      gone = true;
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
      <div className="relative mx-auto flex w-full max-w-[90rem] flex-1 flex-col px-6 md:px-12 lg:static">
        <div className="relative z-10 max-w-[46rem] pt-[3vh] md:pt-[4vh]">
          <p className="font-mono text-[11px] tracking-[0.28em] text-dim uppercase">For credit desks and market makers · BNB Chain</p>
          <h1 className="font-display mt-5 text-[clamp(1.7rem,4.2vw,4rem)] leading-[0.95] font-extrabold whitespace-nowrap uppercase">
            Margin loans
            <br />
            <span className="text-peach">
              the market
              <br />
              can&apos;t read.
            </span>
          </h1>
          <p className="mt-6 max-w-[46ch] text-[17px] leading-relaxed text-paper/75">
            On a public chain your collateral, your debt and your liquidation line tell every trader where you become a forced
            seller. Calpix keeps them encrypted with Zama FHE, and the contract still runs the margin call and the liquidation.
            The chain learns the status of the loan, never an amount.
          </p>
          <div className="mt-7 flex flex-wrap items-center gap-x-6 gap-y-3">
            <Link href="/app/live" className="cx-btn cx-btn-solid">
              Run a loan live, no wallet <ArrowRightIcon size={16} weight="bold" />
            </Link>
            <Link href={`/app/a/${RUN.agreement}`} className="text-sm text-paper/70 underline underline-offset-4 hover:text-paper">
              See a liquidated loan
            </Link>
            <Link href="/demo" className="text-sm text-paper/70 underline underline-offset-4 hover:text-paper">
              Watch the demo, {clock(DEMO_VIDEO.seconds)}
            </Link>
          </div>
        </div>

        <canvas
          ref={canvas}
          className="mt-6 h-[30svh] w-full [image-rendering:pixelated] lg:absolute lg:inset-0 lg:mt-0 lg:h-full"
          aria-hidden="true"
        />
        <div className="relative z-10 mt-auto pb-8">
          <div className="mb-4 flex flex-wrap items-end justify-between gap-4">
            <div className="w-full max-w-[64rem] bg-ink/95 p-4 md:p-5">
              <p className="font-mono text-[10px] tracking-[0.2em] text-dim uppercase">
                A real testnet loan, step {leaf.n} of 6 · {leaf.title} · BNB ${PRICES[step]}
              </p>
              <div className="mt-3 grid gap-4 md:grid-cols-2 md:gap-8">
                <div>
                  <p className="font-mono text-[10px] tracking-[0.2em] text-dim uppercase">A block explorer shows</p>
                  <p className="mt-1.5 text-paper/90">{leaf.publicSees}</p>
                </div>
                <div>
                  <p className="font-mono text-[10px] tracking-[0.2em] text-dim uppercase">Lender and borrower read</p>
                  <p className={`mt-1.5 font-mono text-[14px] ${TONE[leaf.tone]}`}>{leaf.partiesSee}</p>
                </div>
              </div>
              <div className="mt-3 flex flex-wrap gap-x-3">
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
            <p className="bg-ink/80 px-3 py-2 font-mono text-[12px] text-dim">
              public bit = <span className={bit ? "text-coral" : "text-tide"}>{bit}</span> · {LABEL[step]}
            </p>
          </div>
          <div className="grid grid-cols-6 border border-crease bg-ink/85" role="tablist" aria-label="Steps of agreement #2">
            {LEAVES.map((l, i) => (
              <button
                key={l.key}
                role="tab"
                aria-selected={i === step}
                aria-label={`Step ${l.n}: ${l.title}`}
                onClick={() => {
                  setAuto(false);
                  setStep(i);
                }}
                className={`relative border-r border-crease px-2 py-3 text-left last:border-r-0 md:px-4 ${i === step ? "bg-leaf" : "hover:bg-leaf/60"}`}
              >
                <span className={`absolute inset-x-0 top-0 h-0.5 ${i === step ? (BITS[i] ? "bg-coral" : "bg-peach") : "bg-transparent"}`} />
                <span className="block font-mono text-[13px] text-dim lg:text-[10px]">0{l.n}</span>
                <span className="font-display hidden truncate text-sm font-bold uppercase lg:block">{l.title}</span>
              </button>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}

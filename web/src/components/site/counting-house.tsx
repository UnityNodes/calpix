"use client";

import { ArrowRightIcon, ArrowUpRightIcon } from "@phosphor-icons/react";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { Numeral } from "@/components/glyphs";
import { ADDR, EXPLORER } from "@/lib/config";
import { LEAVES, RUN } from "@/lib/proof";
import type { SceneHandle } from "./scene";

const TONE = { peach: "text-peach", tide: "text-tide", coral: "text-coral" } as const;
const SIDE = ["left", "right", "left", "right", "left", "bottom"] as const;

export function CountingHouse() {
  const outer = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const handle = useRef<SceneHandle | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let disposed = false;
    (async () => {
      try {
        await Promise.all([document.fonts.load("800 118px Panchang"), document.fonts.load("600 30px Switzer")]);
        const { createScene } = await import("./scene");
        if (disposed || !canvas.current) return;
        handle.current = createScene(canvas.current, { mobile: window.innerWidth < 768 });
      } catch {
        setFailed(true);
      }
    })();
    const onScroll = () => {
      const o = outer.current;
      if (!o || !handle.current) return;
      const travel = o.offsetHeight - window.innerHeight;
      handle.current.setProgress(Math.min(1, Math.max(0, -o.getBoundingClientRect().top / travel)));
    };
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    const tick = setInterval(onScroll, 250);
    return () => {
      disposed = true;
      clearInterval(tick);
      window.removeEventListener("scroll", onScroll);
      handle.current?.dispose();
    };
  }, []);

  return (
    <div ref={outer} className="relative" style={{ height: `${(LEAVES.length + 1) * 100}svh` }}>
      <div className="sticky top-0 h-svh overflow-hidden">
        {!failed && <canvas ref={canvas} className="absolute inset-0 h-full w-full" aria-hidden="true" />}
        <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_center,transparent_45%,rgba(14,15,19,0.75)_100%)]" />
      </div>

      <div className="absolute inset-0">
        <section className="relative flex h-svh flex-col justify-between bg-[linear-gradient(90deg,rgba(18,19,24,0.85)_0%,rgba(18,19,24,0.35)_45%,transparent_70%)] px-6 pt-28 pb-10 md:px-12 md:pt-32">
          <div>
            <p className="font-mono text-[12px] tracking-[0.2em] text-paper/70 uppercase">Confidential collateral escrow · BNB Chain</p>
            <h1 className="font-display mt-5 max-w-[11ch] text-[clamp(1.85rem,8.1vw,3rem)] md:text-[clamp(3rem,5.4vw,5.2rem)] leading-[0.98] font-extrabold text-peach uppercase drop-shadow-[0_4px_30px_rgba(0,0,0,0.6)]">
              Collateral nobody else can count.
            </h1>
          </div>
          <div className="flex flex-col gap-8 md:flex-row md:items-end md:justify-between">
            <div className="max-w-[44ch]">
              <p className="text-[17px] leading-relaxed text-paper/90 drop-shadow-[0_2px_12px_rgba(0,0,0,0.8)]">
                One lender, one borrower, terms sealed with Zama FHE. The contract weighs the loan against the collateral, calls
                margin and liquidates, and the chain only ever learns which way the scale tips.
              </p>
              <div className="pointer-events-auto mt-6 flex flex-wrap gap-3">
                <Link href="/app" className="cx-btn cx-btn-solid shadow-[0_4px_0_#b9785a]">
                  Open the app
                  <ArrowRightIcon size={16} weight="bold" />
                </Link>
                <a href={`${EXPLORER}/address/${ADDR.escrow}`} target="_blank" rel="noreferrer" className="cx-btn bg-ink/60 backdrop-blur-sm">
                  Contract on BscScan
                </a>
              </div>
            </div>
            <ul className="grid gap-1.5 text-right font-mono text-[12px] tracking-[0.14em] text-paper/60 uppercase">
              <li>Live on BSC testnet</li>
              <li>Agreement #{RUN.agreement} below, real transactions</li>
              <li>Scroll to run it</li>
            </ul>
          </div>
        </section>

        {LEAVES.map((leaf, i) => (
          <section key={leaf.key} className={`flex h-svh items-end px-4 pb-8 md:items-center md:px-12 md:pb-0 ${SIDE[i] === "right" ? "md:justify-end" : SIDE[i] === "bottom" ? "md:items-end md:justify-center md:pb-10" : ""}`}>
            <article className={`pointer-events-auto w-full ${SIDE[i] === "bottom" ? "max-w-[44rem]" : "max-w-[26rem]"} border border-crease bg-ink/80 p-6 backdrop-blur-md md:p-7`}>
              <div className="flex items-center justify-between">
                <span className={`font-mono text-[11px] tracking-[0.2em] uppercase ${TONE[leaf.tone]}`}>Leaf {leaf.n} of 6</span>
                <Numeral n={leaf.n} className="text-dim" />
              </div>
              <h2 className={`font-display mt-3 text-3xl font-extrabold uppercase ${TONE[leaf.tone]}`}>{leaf.title}</h2>
              <p className="mt-3 text-[15px] leading-relaxed text-paper/90">{leaf.body}</p>
              <dl className="mt-5 grid grid-cols-2 gap-4 border-t border-crease pt-4 text-[13px]">
                <div>
                  <dt className="text-[10px] tracking-[0.18em] text-dim uppercase">Chain shows</dt>
                  <dd className="mt-1 text-paper/85">{leaf.publicSees}</dd>
                </div>
                <div>
                  <dt className="text-[10px] tracking-[0.18em] text-dim uppercase">Parties see</dt>
                  <dd className={`mt-1 font-mono text-[12px] ${TONE[leaf.tone]}`}>{leaf.partiesSee}</dd>
                </div>
              </dl>
              <div className="mt-4 flex flex-wrap gap-x-4 gap-y-1 font-mono text-[11px]">
                {leaf.txs.map((tx) => (
                  <a key={tx.hash} href={`${EXPLORER}/tx/${tx.hash}`} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-dim hover:text-peach">
                    {tx.label} {tx.hash.slice(0, 8)}
                    <ArrowUpRightIcon size={11} />
                  </a>
                ))}
              </div>
            </article>
          </section>
        ))}
      </div>
    </div>
  );
}

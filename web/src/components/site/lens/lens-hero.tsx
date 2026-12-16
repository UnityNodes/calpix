"use client";

import { ArrowRightIcon } from "@phosphor-icons/react";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { ADDR, EXPLORER } from "@/lib/config";
import { cipherOf, ratioAt, TERMS, verdictAt, type Verdict } from "./cipher";

const ROWS = (price: number) => [
  { k: "Principal", v: `$${TERMS.principal.toFixed(2)} cUSDC` },
  { k: "Collateral", v: `${TERMS.collateral.toFixed(3)} cWBNB` },
  { k: "Opening ratio", v: `${TERMS.open}%` },
  { k: "Call line", v: `${TERMS.call}%` },
  { k: "Liquidation line", v: `${TERMS.liq}%` },
  { k: "Ratio now", v: `${ratioAt(price).toFixed(1)}%` },
];

const WORD: Record<Verdict, { text: string; tone: string; bit: string }> = {
  covered: { text: "Covered", tone: "text-tide", bit: "0" },
  call: { text: "Margin call", tone: "text-coral", bit: "1" },
  liquidatable: { text: "Liquidatable", tone: "text-coral", bit: "1" },
};

const MIN = 420;
const MAX = 680;
const CALL_PRICE = (TERMS.call * TERMS.principal) / (TERMS.collateral * 100);
const LIQ_PRICE = (TERMS.liq * TERMS.principal) / (TERMS.collateral * 100);

function useTick(ms: number) {
  const [t, setT] = useState(1);
  useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const id = window.setInterval(() => setT((v) => v + 1), ms);
    return () => window.clearInterval(id);
  }, [ms]);
  return t;
}

function useLens(ref: React.RefObject<HTMLElement | null>) {
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    let manual = 0;
    let raf = 0;
    const set = (x: number, y: number) => {
      el.style.setProperty("--lx", `${x}px`);
      el.style.setProperty("--ly", `${y}px`);
    };
    const onMove = (e: PointerEvent) => {
      const r = el.getBoundingClientRect();
      manual = performance.now();
      set(e.clientX - r.left, e.clientY - r.top);
    };
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const loop = (t: number) => {
      if (t - manual > 2200) {
        const r = el.getBoundingClientRect();
        const s = t / 1000;
        set(r.width * (0.62 + Math.sin(s * 0.7) * 0.22), r.height * (0.5 + Math.sin(s * 1.13) * 0.36));
      }
      raf = requestAnimationFrame(loop);
    };
    if (reduce) {
      const r = el.getBoundingClientRect();
      set(r.width * 0.7, r.height * 0.5);
    } else raf = requestAnimationFrame(loop);
    el.addEventListener("pointermove", onMove);
    return () => {
      cancelAnimationFrame(raf);
      el.removeEventListener("pointermove", onMove);
    };
  }, [ref]);
}

export function LensHero() {
  const [price, setPrice] = useState(600);
  const tick = useTick(120);
  const ticket = useRef<HTMLDListElement>(null);
  useLens(ticket);
  const ratio = ratioAt(price);
  const verdict = verdictAt(ratio);
  const word = WORD[verdict];
  const rows = ROWS(price);
  const pos = (p: number) => ((p - MIN) / (MAX - MIN)) * 100;

  return (
    <section className="relative overflow-hidden pt-24 md:pt-28">
      <div className="lens-grid pointer-events-none absolute inset-0 opacity-40" aria-hidden="true" />
      <div className="relative mx-auto grid max-w-[90rem] gap-12 px-6 md:px-12 lg:grid-cols-[minmax(0,1fr)_minmax(0,34rem)] lg:gap-16">
        <div className="flex flex-col justify-center">
          <p className="font-mono text-[11px] tracking-[0.28em] text-dim uppercase">Confidential collateral escrow · BNB Chain</p>
          <h1 className="font-display mt-6 text-[clamp(2.2rem,4.9vw,5.2rem)] leading-[0.92] font-extrabold text-paper uppercase">
            Collateral nobody else can <span className="text-peach">count.</span>
          </h1>
          <p className="mt-7 max-w-[48ch] text-[17px] leading-relaxed text-paper/75">
            These loan terms are what the chain stores: ciphertext. Your cursor is the key a party holds. Drag the price
            and watch what outsiders get: one word.
          </p>
          <div className="mt-9 flex flex-wrap gap-3">
            <Link href="/app" className="cx-btn cx-btn-solid">
              Open the app <ArrowRightIcon size={16} weight="bold" />
            </Link>
            <a href={`${EXPLORER}/address/${ADDR.escrow}`} target="_blank" rel="noreferrer" className="cx-btn">
              Contract on BscScan
            </a>
          </div>
        </div>

        <div>
          <div className="relative border border-crease bg-deep select-none">
            <div className="flex items-center justify-between border-b border-crease px-5 py-3 font-mono text-[11px] tracking-[0.18em] text-dim uppercase">
              <span>Agreement #2 · storage</span>
              <span>euint64 × 6</span>
            </div>
            <dl ref={ticket} className="relative cursor-none touch-none" style={{ ["--lx" as string]: "70%", ["--ly" as string]: "50%" }}>
              {rows.map((r, i) => (
                <div key={r.k} className="grid grid-cols-[9.5rem_1fr] items-baseline border-b border-crease/70 px-5 py-4 last:border-b-0 md:grid-cols-[11rem_1fr]">
                  <dt className="text-[13px] text-dim">{r.k}</dt>
                  <dd className="relative font-mono text-[15px] md:text-[17px]">
                    <span className="lens-cipher block truncate text-paper/30">0x{cipherOf(r.v + "········", tick * 7 + i).slice(0, 14)}</span>
                  </dd>
                </div>
              ))}
              <div className="lens-plain pointer-events-none absolute inset-0" aria-hidden="true">
                {rows.map((r) => (
                  <div key={r.k} className="grid grid-cols-[9.5rem_1fr] items-baseline border-b border-transparent bg-leaf px-5 py-4 last:border-b-0 md:grid-cols-[11rem_1fr]">
                    <span className="text-[13px] text-paper/80">{r.k}</span>
                    <span className="font-mono text-[15px] text-peach md:text-[17px]">{r.v}</span>
                  </div>
                ))}
              </div>
              <div className="lens-ring pointer-events-none absolute" aria-hidden="true" />
            </dl>
          </div>
          <p className="mt-3 font-mono text-[11px] tracking-[0.16em] text-dim uppercase">The circle is a party&apos;s key. Outside it, ciphertext.</p>

          <div className="mt-8">
            <div className="flex items-baseline justify-between">
              <label htmlFor="bnb" className="font-mono text-[11px] tracking-[0.2em] text-dim uppercase">
                BNB / USD feed
              </label>
              <span className="font-display text-2xl font-bold text-paper tabular-nums">${price}</span>
            </div>
            <div className="relative mt-4 h-10">
              <div className="absolute inset-x-0 top-1/2 h-px bg-crease" />
              <div className="absolute top-1/2 h-px bg-coral" style={{ left: 0, width: `${pos(CALL_PRICE)}%` }} />
              {[
                { p: CALL_PRICE, l: "call", top: true },
                { p: LIQ_PRICE, l: "liquidate", top: false },
              ].map((m) => (
                <span key={m.l} className="absolute top-0 h-full border-l border-coral/60" style={{ left: `${pos(m.p)}%` }}>
                  <span className={`absolute -translate-x-1/2 font-mono text-[10px] tracking-[0.14em] text-coral/80 uppercase ${m.top ? "-top-5" : "-bottom-5"}`}>{m.l}</span>
                </span>
              ))}
              <input
                id="bnb"
                type="range"
                min={MIN}
                max={MAX}
                step={5}
                value={price}
                onChange={(e) => setPrice(Number(e.target.value))}
                className="lens-range absolute inset-0 w-full"
              />
            </div>
          </div>
        </div>
      </div>

      <div className="relative mt-16 border-y border-crease bg-deep/70">
        <div className="mx-auto grid max-w-[90rem] items-end gap-4 px-6 py-8 md:grid-cols-[14rem_1fr_auto] md:px-12 md:py-10">
          <p className="font-mono text-[11px] leading-relaxed tracking-[0.2em] text-dim uppercase">
            What everyone else
            <br />
            learns from a check
          </p>
          <p
            key={verdict}
            className={`font-display min-w-0 whitespace-nowrap text-[clamp(1.6rem,6.2vw,7rem)] leading-[0.85] font-extrabold uppercase ${word.tone}`}
            aria-live="polite"
          >
            {word.text.split("").map((c, i) => (
              <span key={i} className="lens-flip inline-block" style={{ animationDelay: `${i * 28}ms` }}>
                {c === " " ? " " : c}
              </span>
            ))}
          </p>
          <p className="font-mono text-sm text-dim md:text-right">
            public bit
            <span className={`font-display ml-3 inline-block text-5xl font-extrabold ${word.tone}`}>{word.bit}</span>
          </p>
        </div>
      </div>
    </section>
  );
}

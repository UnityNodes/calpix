"use client";

import Link from "next/link";
import { ArrowCounterClockwiseIcon, ArrowUpRightIcon, PlayIcon } from "@phosphor-icons/react";
import { useEffect, useState } from "react";
import { DitherGlyph } from "@/components/bit/glyph";
import { LAB, PRICES, bracket, callPrice, shortAt, type Bracket } from "@/lib/leak";

const TICK_MS = 140;
const SPAN = LAB.from - LAB.to;
const REPO = "https://github.com/UnityNodes/calpix/blob/master";
const TESTS = [
  { name: "test_probe_publishedBitsBracketTheCallPrice", says: "31 published checks put the call price between $500 and $510." },
  { name: "test_probe_sealedBitsLeaveTheCallPriceUnknown", says: "The same 31 checks, sealed: no bound at all, status still Active." },
  { name: "test_sealedCheck_publicTranscriptIsTheSameWhetherCoveredOrShort", says: "A sealed check emits the same events whether the loan is covered or short." },
];

const usd = (n: number) => `$${n.toLocaleString("en-US", { maximumFractionDigits: 2 })}`;
const at = (price: number) => ((LAB.from - price) / SPAN) * 100;

function known({ lo, hi }: Bracket) {
  if (lo !== null && hi !== null) return `between ${usd(lo)} and ${usd(hi)}`;
  if (hi !== null) return `at or below ${usd(hi)}`;
  if (lo !== null) return `above ${usd(lo)}`;
  return "unknown";
}

function Track({ range, tone, mark }: { range: Bracket | null; tone: "coral" | "tide"; mark?: number }) {
  const left = range && range.hi !== null ? at(range.hi) : 0;
  const right = range && range.lo !== null ? at(range.lo) : 100;
  return (
    <div>
      <div className="relative h-5 border border-crease bg-deep">
        <div
          className={`absolute inset-y-0 transition-[left,width] duration-150 motion-reduce:transition-none ${tone === "coral" ? "bg-coral" : "bg-tide/70"}`}
          style={{ left: `${left}%`, width: `${Math.max(right - left, 1.2)}%` }}
        />
        {mark !== undefined && <div className="absolute -inset-y-1 w-0.5 bg-paper" style={{ left: `${at(mark)}%` }} />}
      </div>
      <div className="mt-1 flex justify-between font-mono text-[11px] text-dim">
        <span>{usd(LAB.from)}</span>
        <span>{usd((LAB.from + LAB.to) / 2)}</span>
        <span>{usd(LAB.to)}</span>
      </div>
    </div>
  );
}

function Strip({ collateral, count, sealed }: { collateral: number; count: number; sealed: boolean }) {
  return (
    <div className="grid h-12 grid-cols-[repeat(31,minmax(0,1fr))] items-end gap-px sm:gap-0.5" aria-hidden="true">
      {PRICES.map((price, i) => {
        if (i >= count) return <span key={price} className="h-full border border-crease" />;
        if (sealed) return <span key={price} className="leak-sealed h-full" />;
        return shortAt(collateral, price) ? <span key={price} className="h-full bg-coral" /> : <span key={price} className="h-2/5 bg-tide" />;
      })}
    </div>
  );
}

export function LeakLab() {
  const [collateral, setCollateral] = useState<number>(LAB.collateral.start);
  const [count, setCount] = useState(0);
  const [playing, setPlaying] = useState(false);
  const total = PRICES.length;
  const running = playing && count < total;
  const done = count === total;

  useEffect(() => {
    if (!running) return;
    const timer = setInterval(() => setCount((c) => Math.min(c + 1, total)), TICK_MS);
    return () => clearInterval(timer);
  }, [running, total]);

  const reset = () => {
    setPlaying(false);
    setCount(0);
  };
  const run = () => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      setCount(total);
      return;
    }
    setCount(0);
    setPlaying(true);
  };

  const seen = bracket(collateral, count);
  const truth = callPrice(collateral);
  const last = count ? PRICES[count - 1] : null;
  const width = seen.lo !== null && seen.hi !== null ? seen.hi - seen.lo : null;

  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-10">
      <header>
        <h1 className="font-display text-[clamp(1.5rem,8vw,3.4rem)] leading-none font-extrabold text-peach uppercase">Leak Lab</h1>
        <p className="mt-3 max-w-[62ch] text-sm text-paper/75">
          A margin check answers one question: is the collateral still enough at today&apos;s price? Publish every answer and the answers add up to the
          loan&apos;s liquidation price. Run the same 31 checks both ways and see what an outsider learns.
        </p>
      </header>

      <section className="leaf grid grid-cols-[minmax(0,1fr)] gap-6 p-5 md:grid-cols-[minmax(0,1fr)_auto] md:items-end md:p-6">
        <div>
          <h2 className="font-mono text-[11px] tracking-[0.2em] text-dim uppercase">The secret, known to the two parties only</h2>
          <p className="mt-3 text-sm text-paper/85">
            {LAB.debt.toLocaleString("en-US")} cUSDC lent against <span className="font-semibold text-peach">{collateral} cWBNB</span>, margin call at{" "}
            {LAB.callBps / 100}% cover. The call comes when BNB falls under <span className="font-semibold text-peach">{usd(truth)}</span>. A trader who learns
            that price can push the market to it.
          </p>
          <label className="mt-5 block max-w-md text-sm text-paper/70">
            <span className="flex justify-between">
              <span>Change the collateral</span>
              <span className="font-mono text-paper">{collateral} cWBNB</span>
            </span>
            <input
              type="range"
              className="mt-2 w-full accent-peach"
              min={LAB.collateral.min}
              max={LAB.collateral.max}
              step={1}
              value={collateral}
              onChange={(e) => {
                setCollateral(Number(e.target.value));
                reset();
              }}
            />
          </label>
        </div>
        <div className="flex flex-wrap gap-3">
          <button type="button" className="cx-btn cx-btn-solid" onClick={run} disabled={running}>
            <PlayIcon weight="fill" aria-hidden="true" />
            {done ? "Run again" : "Run 31 checks"}
          </button>
          <button type="button" className="cx-btn" onClick={reset} disabled={count === 0}>
            <ArrowCounterClockwiseIcon aria-hidden="true" />
            Reset
          </button>
        </div>
      </section>

      <p className="font-mono text-[12px] text-dim" aria-live={running ? "off" : "polite"}>
        {last === null
          ? `Price walks from ${usd(LAB.from)} down to ${usd(LAB.to)} in ${usd(LAB.step)} steps, one check per step.`
          : `Check ${count} of ${total}: BNB at ${usd(last)}.`}
      </p>

      <div className="grid grid-cols-[minmax(0,1fr)] gap-5 lg:grid-cols-2">
        <section className="leaf min-w-0 border-coral/50 p-5 md:p-6">
          <h2 className="font-display text-lg font-bold text-coral uppercase">Every check public</h2>
          <p className="mt-1 text-sm text-paper/70">The naive design: each answer lands on chain as a bit anyone can read.</p>
          <div className="mt-5">
            <Strip collateral={collateral} count={count} sealed={false} />
            <p className="mt-2 flex gap-4 font-mono text-[11px] text-dim">
              <span>
                <span className="mr-1.5 inline-block h-1.5 w-2.5 bg-tide align-middle" />0 covered
              </span>
              <span>
                <span className="mr-1.5 inline-block h-3 w-2.5 bg-coral align-middle" />1 short
              </span>
            </p>
          </div>
          <div className="mt-6">
            <p className="mb-2 text-sm text-paper/85">
              Outsider&apos;s notebook: call price is <span className="font-semibold text-coral">{known(seen)}</span>
            </p>
            <Track range={seen} tone="coral" mark={done ? truth : undefined} />
          </div>
          <p className="mt-5 text-sm text-paper/70">
            {done && width !== null
              ? `Found. ${total} bits narrowed the call price to a ${usd(width)} window, and the real one, ${usd(truth)}, sits inside it.`
              : "Each 0 lowers the ceiling. The first 1 sets the floor."}
          </p>
        </section>

        <section className="leaf min-w-0 border-tide/50 p-5 md:p-6">
          <h2 className="font-display text-lg font-bold text-tide uppercase">Calpix: checks sealed</h2>
          <p className="mt-1 text-sm text-paper/70">The escrow compares encrypted numbers. The answer is a ciphertext only the lender and the borrower can open.</p>
          <div className="mt-5">
            <Strip collateral={collateral} count={count} sealed />
            <p className="mt-2 font-mono text-[11px] text-dim">
              <span className="leak-sealed mr-1.5 inline-block h-3 w-2.5 align-middle" />
              sealed answer, same shape for 0 and 1
            </p>
          </div>
          <div className="mt-6">
            <p className="mb-2 text-sm text-paper/85">
              Outsider&apos;s notebook: call price is <span className="font-semibold text-tide">unknown</span>
            </p>
            <Track range={null} tone="tide" />
          </div>
          <div className="mt-5 flex items-center gap-4">
            <DitherGlyph text="0" tone="tide" cell={3} className="h-12 w-12 shrink-0" label="public bit 0, no margin call in force" />
            <p className="text-sm text-paper/70">
              {done ? `${total} checks later the public bit still reads 0 and the outsider has no bound at all.` : "The one public bit stays 0: no margin call in force."}
            </p>
          </div>
        </section>
      </div>

      <section className="grid grid-cols-[minmax(0,1fr)] gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.15fr)]">
        <div className="leaf p-5 md:p-6">
          <h2 className="font-mono text-[11px] tracking-[0.2em] text-dim uppercase">What Calpix still shows</h2>
          <ul className="mt-4 grid gap-3 text-sm text-paper/80">
            <li>
              One bit, when the status moves. A party publishes a check only to call margin or liquidate, and at that moment everyone learns the loan is
              short at the current price. The contract needs that bit to enforce anything.
            </li>
            <li>That a check happened, and who asked for it. The transaction is public, the answer is not.</li>
            <li>Six checks per party per agreement per hour, so neither side can sweep the other&apos;s numbers with a fast series either.</li>
          </ul>
        </div>

        <div className="leaf p-5 md:p-6">
          <h2 className="font-mono text-[11px] tracking-[0.2em] text-dim uppercase">Check it against the contract</h2>
          <p className="mt-4 text-sm text-paper/80">
            This page replays the arithmetic in your browser. The proof runs against the escrow itself, with the same loan and the same 31 prices:
          </p>
          <pre className="mt-3 overflow-x-auto border border-crease bg-deep p-3 font-mono text-[12px] text-paper">forge test --match-test &quot;test_probe|test_sealedCheck&quot; -vv</pre>
          <ul className="mt-4 grid gap-3">
            {TESTS.map((t) => (
              <li key={t.name} className="text-sm text-paper/70">
                <code className="font-mono text-[12px] break-all text-paper">{t.name}</code>
                <br />
                {t.says}
              </li>
            ))}
          </ul>
          <div className="mt-5 flex flex-wrap gap-x-6 gap-y-2 text-sm">
            <a href={`${REPO}/test/CalpixEscrow.t.sol`} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-peach underline underline-offset-4">
              The tests <ArrowUpRightIcon aria-hidden="true" />
            </a>
            <a href={`${REPO}/PRIVACY.md`} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-peach underline underline-offset-4">
              Full leak list <ArrowUpRightIcon aria-hidden="true" />
            </a>
            <Link href="/app/live" className="text-peach underline underline-offset-4">
              Run a sealed check on BSC testnet
            </Link>
          </div>
        </div>
      </section>
    </div>
  );
}

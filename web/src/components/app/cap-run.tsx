"use client";

import Link from "next/link";
import { ArrowUpRightIcon, KeyIcon, PlayIcon } from "@phosphor-icons/react";
import { useQueryClient } from "@tanstack/react-query";
import { useEffect, useMemo } from "react";
import { privateKeyToAddress } from "viem/accounts";
import { DitherGlyph } from "@/components/bit/glyph";
import { publicBit } from "@/components/bit/status-bit";
import { PublicTimeline } from "@/components/app/public-timeline";
import { PoolNotice, RunButton, RunStep, RunTabs, useNow, usePoolNotice, type RunRow } from "@/components/app/run-parts";
import { SealedBook } from "@/components/app/sealed-book";
import { statusLabel, statusTone } from "@/components/app/status-strip";
import { WhoKnows } from "@/components/app/who-knows";
import { ZamaNotice } from "@/components/app/zama-notice";
import type { Status } from "@/lib/chain";
import { useCapRun } from "@/lib/cap-run";
import { CAP_FLOW, CAP_TERMS, type CapAction } from "@/lib/cap-terms";
import { EXPLORER } from "@/lib/config";
import { short } from "@/lib/format";
import { useAgreement } from "@/lib/hooks";
import { walletsOf } from "@/lib/run-kit";

const ROWS: Array<RunRow<CapAction>> = [
  {
    action: "wallets",
    title: "Make three wallets in this browser",
    button: "Make the wallets",
    about: "Your browser generates keys for lender A, lender B and one borrower. Our server never sees them: it only sends test BNB for gas.",
    takes: "about 40 s",
  },
  {
    action: "first",
    title: "Lender A lends, with a cap",
    button: "Open A's loan",
    about: "A lends 0.5 cUSDC and writes one more encrypted term: this borrower may owe at most 0.8 cUSDC to all Calpix lenders together.",
    takes: "about 30 s",
  },
  {
    action: "calm",
    title: "Lender A checks",
    button: "Check as lender A",
    about: "The borrower owes 0.505 cUSDC in total, so the cap holds. The answer comes back sealed.",
    takes: "about 20 s",
  },
  {
    action: "second",
    title: "The borrower goes to lender B",
    button: "Borrow from lender B",
    about: "Lender B lends another 0.5 cUSDC. It set no cap and nobody told lender A. The total is now over A's cap, and only the borrower can read it.",
    takes: "about 45 s",
  },
  {
    action: "breach",
    title: "Lender A checks again",
    button: "Check again as lender A",
    about: "Same loan, same price, same collateral. The contract compares the encrypted total with the encrypted cap, without asking the borrower or lender B.",
    takes: "about 25 s",
  },
  {
    action: "cure",
    title: "Pay lender B, cure lender A",
    button: "Repay 0.3 cUSDC to lender B",
    about: "A's margin call ends once the borrower owes less in total. It pays B, and A's next check comes back covered.",
    takes: "about 40 s",
  },
  {
    action: "finish",
    title: "Repay both and close",
    button: "Close both loans",
    about: "The borrower repays the rest, the collateral comes back twice, and the unspent gas returns to the demo.",
    takes: "about 45 s",
  },
];
const ROLES = [
  { key: "lender", label: "lender A" },
  { key: "second", label: "lender B" },
  { key: "borrower", label: "borrower" },
] as const;

function capBit(status: Status) {
  return status === "MarginCall" ? { ...publicBit(status), says: "A's loan is short" } : publicBit(status);
}

export function CapRun() {
  const qc = useQueryClient();
  const now = useNow();
  const unavailable = usePoolNotice();
  const { run, busy, act, reset } = useCapRun();
  const beat = `${busy ?? ""}:${run.stage ?? ""}:${run.done.length}`;

  useEffect(() => {
    qc.invalidateQueries({ queryKey: ["agreement"] });
    qc.invalidateQueries({ queryKey: ["timeline"] });
  }, [beat, qc]);

  const readers = useMemo(() => {
    if (!run.keys) return [];
    const { lender, borrower } = walletsOf(run);
    return [
      { label: "lender A", wallet: lender },
      { label: "the borrower", wallet: borrower },
    ];
  }, [run]);
  const agreement = useAgreement(BigInt(run.id ?? 0));
  const a = run.id && agreement.data && agreement.data.status !== "None" ? agreement.data : null;
  const status = a?.status ?? "None";
  const bit = capBit(status);
  const over = run.stage === "closed";
  const isNext = (action: CapAction) => CAP_FLOW[action].from.includes(run.stage);
  const left = run.cureDeadline ? Math.max(0, run.cureDeadline - now) : null;

  return (
    <div className="grid gap-8">
      <RunTabs here="/app/live/cap" />
      <div className="leaf grid items-stretch overflow-hidden md:grid-cols-[1fr_minmax(0,24rem)]">
        <div className="p-6 md:p-10">
          <p className="font-mono text-[11px] tracking-[0.24em] text-dim uppercase">Live run · BSC testnet · no wallet</p>
          <h1 className="font-display mt-3 text-[clamp(1.9rem,6.5vw,3.6rem)] leading-[1.02] font-extrabold text-peach uppercase">
            Two lenders,
            <br />
            one cap
          </h1>
          <p className="mt-5 max-w-[52ch] text-sm text-paper/75">
            Lender A wants to know if this borrower owes too much to everyone else. The borrower will not show its other loans. Here A gets its answer anyway:
            one bit, and no amount.
          </p>
          <p className="mt-3 max-w-[52ch] text-xs text-dim">
            Seven buttons, about five minutes. Your browser holds all three keys and signs every transaction. No auditor is named in these loans, so not even
            the public demo key can read them.
          </p>
          {run.keys && (
            <dl className="mt-6 grid gap-2 font-mono text-[12px]">
              {ROLES.map((role) => {
                const key = run.keys?.[role.key];
                if (!key) return null;
                const address = privateKeyToAddress(key);
                return (
                  <div key={role.key} className="flex flex-wrap items-center gap-x-3 gap-y-1">
                    <dt className="flex w-24 items-center gap-1.5 text-dim">
                      <KeyIcon size={13} />
                      {role.label}
                    </dt>
                    <dd>
                      <a href={`${EXPLORER}/address/${address}`} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-paper/85 hover:text-peach">
                        {short(address)}
                        <ArrowUpRightIcon size={11} />
                      </a>
                      <span className="ml-3 text-dim">key held in this tab</span>
                    </dd>
                  </div>
                );
              })}
            </dl>
          )}
          {a && (
            <p className={`font-display mt-6 text-xl font-bold uppercase ${statusTone(status)}`}>
              A&apos;s loan #{run.id} · {statusLabel(status)}
              <span className="ml-3 font-mono text-sm font-normal text-dim normal-case">BNB ${String(CAP_TERMS.priceUsd)}, unchanged</span>
            </p>
          )}
        </div>
        <div className="relative flex flex-col justify-between border-t border-crease bg-ink/60 p-6 md:border-t-0 md:border-l">
          <p className="font-mono text-[11px] tracking-[0.2em] text-dim uppercase">What the chain shows</p>
          <DitherGlyph text={bit.text} tone={bit.tone} cell={5} className="my-4 h-28 w-full md:h-48" label={`public bit ${bit.text}, ${bit.says}`} />
          <p className="font-mono text-[12px] text-dim">
            public bit {bit.text}: {bit.says}
          </p>
        </div>
      </div>
      {!over && <ZamaNotice started={run.stage !== null} />}

      <div className="grid gap-6 lg:grid-cols-2">
        <div className="grid content-start gap-3">
          {run.stage === null && <PoolNotice text={unavailable} />}
          <ol className="grid gap-3">
            {ROWS.map((row, i) => (
              <RunStep
                key={row.action}
                n={i + 1}
                row={row}
                items={run.steps[row.action]}
                running={busy === row.action}
                next={isNext(row.action)}
                error={run.error}
                button={
                  <>
                    <RunButton row={row} disabled={Boolean(busy)} retry={Boolean(run.error && run.steps[row.action])} onRun={() => act(row.action)} />
                    {row.action === "cure" && left !== null && (
                      <p className="mt-3 font-mono text-xs text-coral">
                        {left > 0 ? `${Math.ceil(left / 60)} min left to cure` : "the window is over; a repayment still counts until lender A checks again"}
                      </p>
                    )}
                  </>
                }
              />
            ))}
          </ol>
          {over && (
            <section className="leaf border-tide/50 p-5">
              <h2 className="font-display text-base font-bold tracking-[0.06em] uppercase">Lender A never saw loan B</h2>
              <p className="mt-3 max-w-[58ch] text-sm text-paper/75">
                It still learned when the borrower owed too much and when it stopped. The borrower could not hide the breach, and nobody had to be trusted with
                both loans.
              </p>
              <div className="mt-5 flex flex-wrap items-center gap-3">
                <Link href={`/app/a/${run.id}`} className="cx-btn h-11">
                  Open A&apos;s loan #{run.id}
                </Link>
                <Link href={`/app/a/${run.otherId}`} className="cx-btn h-11">
                  Open B&apos;s loan #{run.otherId}
                </Link>
                <button type="button" className="cx-btn cx-btn-solid h-11" onClick={reset}>
                  <PlayIcon size={14} weight="fill" />
                  Run it again
                </button>
              </div>
            </section>
          )}
          {run.stage !== null && !over && !busy && (
            <p className="text-xs text-dim">
              The wallets and the run live in this tab until you close it.{" "}
              <button type="button" className="underline underline-offset-4 hover:text-paper" onClick={reset}>
                Start over with new wallets
              </button>
            </p>
          )}
        </div>

        <div className="grid content-start gap-6">
          <WhoKnows run={run} status={status} />
          {a && (
            <>
              <SealedBook key={`${run.id}:${run.stage ?? ""}`} a={a} price={Number(CAP_TERMS.priceUsd)} live readers={readers} />
              <PublicTimeline id={String(run.id)} />
            </>
          )}
        </div>
      </div>
    </div>
  );
}

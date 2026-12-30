"use client";

import Link from "next/link";
import { ArrowUpRightIcon, KeyIcon, PlayIcon } from "@phosphor-icons/react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useMemo } from "react";
import { privateKeyToAddress } from "viem/accounts";
import { DitherGlyph } from "@/components/bit/glyph";
import { publicBit } from "@/components/bit/status-bit";
import { PoolNotice, RunButton, RunStep, RunTabs, useNow, usePoolNotice, type RunRow } from "@/components/app/run-parts";
import { PublicTimeline } from "@/components/app/public-timeline";
import { SealedBook } from "@/components/app/sealed-book";
import { StatusStrip, statusLabel, statusTone } from "@/components/app/status-strip";
import { ZamaNotice } from "@/components/app/zama-notice";
import { Numeral } from "@/components/glyphs";
import { publicClient, readPrice } from "@/lib/chain";
import { EXPLORER } from "@/lib/config";
import { dollars, short } from "@/lib/format";
import { useAgreement } from "@/lib/hooks";
import { walletsOf } from "@/lib/run-kit";
import { FLOW, useSelfRun, type Action } from "@/lib/self-run";


const ENDED = ["closed", "liquidated"];
const BIT_STEPS = ["settle", "seize"];
type Row = RunRow<Action>;

const WALLETS: Row = {
  action: "wallets",
  title: "Make two wallets in this browser",
  button: "Make the wallets",
  about: "Your browser generates a lender key and a borrower key. Our server never sees them: it only sends both addresses test BNB for gas. The wallets mint and wrap their own test tokens.",
  takes: "about 30 s",
};
const OPENING: Row[] = [
  {
    action: "start",
    title: "Open the loan",
    button: "Open the loan",
    about: "The lender offers 1 cUSDC against cWBNB: opening ratio 174%, call line 153%, liquidation line 143%. Every one of those numbers is encrypted in this tab before it is sent.",
    takes: "about 20 s",
  },
  {
    action: "fund",
    title: "Post collateral and draw",
    button: "Post collateral and draw",
    about: "The borrower locks 0.003 cWBNB and takes the loan. The escrow compares the two without seeing either amount.",
    takes: "about 10 s",
  },
  {
    action: "check",
    title: "Run a routine check",
    button: "Check the loan",
    about: "The lender asks whether the loan fell below the call line. The answer comes back sealed, for the parties only.",
    takes: "about 20 s",
  },
  {
    action: "drop",
    title: "Drop the price",
    button: "Drop BNB to $500",
    about: "At $500 the ratio is 148.5%, under the call line. The same check now finds the loan short, and the lender makes that one bit public.",
    takes: "about 25 s",
  },
];
const TOP_UP: Row = {
  action: "topup",
  title: "Top up",
  button: "Top up as the borrower",
  about: "The borrower adds 0.0004 cWBNB and proves the cure with a new check.",
  takes: "about 25 s",
};
const LAPSE: Row = {
  action: "lapse",
  title: "Let the window lapse",
  button: "Let the window lapse",
  about: "The borrower stays silent. Once the 60-second window is over, the lender checks again and liquidates.",
  takes: "up to 2 min",
};
const REPAY: Row = {
  action: "repay",
  title: "Repay and close",
  button: "Repay and close",
  about: "The borrower repays 1.01 cUSDC. One public bit says the debt is zero and the collateral goes back.",
  takes: "about 15 s",
};

export function LiveRun() {
  const qc = useQueryClient();
  const now = useNow();
  const { run, busy, act, reset } = useSelfRun();
  const unavailable = usePoolNotice();
  const id = run.id;
  const over = run.stage !== null && ENDED.includes(run.stage);
  const beat = `${busy ?? ""}:${run.stage ?? ""}:${run.done.length}`;

  useEffect(() => {
    qc.invalidateQueries({ queryKey: ["agreement"] });
    qc.invalidateQueries({ queryKey: ["timeline"] });
    qc.invalidateQueries({ queryKey: ["price"] });
  }, [beat, qc]);

  const parties = useMemo(
    () => (run.keys ? { lender: privateKeyToAddress(run.keys.lender), borrower: privateKeyToAddress(run.keys.borrower) } : null),
    [run.keys],
  );
  const readers = useMemo(() => {
    if (!run.keys) return [];
    const wallets = walletsOf(run);
    return [
      { label: "the lender", wallet: wallets.lender },
      { label: "the borrower", wallet: wallets.borrower },
    ];
  }, [run]);
  const agreement = useAgreement(BigInt(id ?? 0));
  const a = id && agreement.data && agreement.data.status !== "None" ? agreement.data : null;
  const price = useQuery({
    queryKey: ["price", a?.priceFeed],
    enabled: Boolean(a),
    refetchInterval: 10_000,
    queryFn: () => readPrice(a!.priceFeed),
  });
  const sent = useQuery({
    queryKey: ["live-sent", parties?.lender, run.stage],
    enabled: over && Boolean(parties),
    queryFn: async () => {
      const counts = await Promise.all([parties!.lender, parties!.borrower].map((address) => publicClient.getTransactionCount({ address })));
      return counts[0] + counts[1];
    },
  });

  const status = a?.status ?? "None";
  const bit = publicBit(status);
  const took: Action | null = run.steps.lapse ? "lapse" : run.steps.topup ? "topup" : null;
  const rows: Row[] = [WALLETS, ...OPENING, ...(took === "lapse" ? [LAPSE] : took === "topup" ? [TOP_UP, REPAY] : [])];
  const fork = !took && run.stage === "called";
  const isNext = (action: Action) => FLOW[action].from.includes(run.stage);
  const left = run.cureDeadline ? run.cureDeadline - now : null;
  const bits = Object.values(run.steps)
    .flat()
    .filter((i) => i.state === "done" && BIT_STEPS.includes(i.key)).length;

  const button = (row: Row, solid = true) => (
    <RunButton row={row} solid={solid} disabled={Boolean(busy) || !isNext(row.action)} retry={Boolean(run.error && run.steps[row.action])} onRun={() => act(row.action)} />
  );

  return (
    <div className="grid gap-8">
      <RunTabs here="/app/live" />
      <div className="leaf grid items-stretch overflow-hidden md:grid-cols-[1fr_minmax(0,24rem)]">
        <div className="p-6 md:p-10">
          <p className="font-mono text-[11px] tracking-[0.24em] text-dim uppercase">Live run · BSC testnet · no wallet</p>
          <h1 className="font-display mt-3 text-[clamp(1.9rem,6.5vw,3.6rem)] leading-[1.02] font-extrabold text-peach uppercase">Be the lender and the borrower</h1>
          <p className="mt-5 max-w-[52ch] text-sm text-paper/75">
            Seven buttons, about four minutes. Your browser makes two wallets, encrypts every amount itself and signs every transaction. Our server does one
            thing: it sends the two wallets test BNB for gas.
          </p>
          <p className="mt-3 max-w-[52ch] text-xs text-dim">
            The amounts named in the steps are what your wallets send. On chain they are ciphertexts: decrypt them here as the lender, as the borrower, or as
            the public demo auditor.
          </p>
          {parties && (
            <dl className="mt-6 grid gap-2 font-mono text-[12px]">
              {(["lender", "borrower"] as const).map((role) => (
                <div key={role} className="flex flex-wrap items-center gap-x-3 gap-y-1">
                  <dt className="flex w-24 items-center gap-1.5 text-dim">
                    <KeyIcon size={13} />
                    {role}
                  </dt>
                  <dd>
                    <a href={`${EXPLORER}/address/${parties[role]}`} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-paper/85 hover:text-peach">
                      {short(parties[role])}
                      <ArrowUpRightIcon size={11} />
                    </a>
                    <span className="ml-3 text-dim">key held in this tab</span>
                  </dd>
                </div>
              ))}
            </dl>
          )}
          {a && (
            <p className={`font-display mt-6 text-xl font-bold uppercase ${statusTone(status)}`}>
              Agreement #{id} · {statusLabel(status)}
              {price.data && <span className="ml-3 font-mono text-sm font-normal text-dim normal-case">BNB {dollars(price.data.usd)}</span>}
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
      <StatusStrip status={status} />

      <div className="grid gap-6 lg:grid-cols-2">
        <div className="grid content-start gap-3">
          {run.stage === null && <PoolNotice text={unavailable} />}
          <ol className="grid gap-3">
            {rows.map((row, i) => (
              <RunStep key={row.action} n={i + 1} row={row} items={run.steps[row.action]} running={busy === row.action} next={isNext(row.action)} error={run.error} button={button(row)} />
            ))}
            {fork && (
              <li className="leaf border-peach/60 p-5">
                <h2 className="font-display flex items-baseline gap-3 text-base font-bold tracking-[0.06em] uppercase">
                  <Numeral n={6} className="text-peach" />
                  Your call
                </h2>
                <p className="mt-2 max-w-[60ch] text-sm text-paper/70">
                  The margin call is public. What the borrower does next is up to you. Top up 0.0004 cWBNB and prove the cure with a new check, or stay silent
                  until the 60-second window is over and let the lender liquidate.
                </p>
                {left !== null && (
                  <p className="mt-3 font-mono text-sm text-coral">{left > 0 ? `time to top up ends in ${left} s` : "the window is over; a top-up still counts until the lender checks again"}</p>
                )}
                <div className="mt-4 flex flex-wrap gap-3">
                  {button(TOP_UP)}
                  {button(LAPSE, false)}
                </div>
              </li>
            )}
            {!took && (
              <li className="leaf p-5 opacity-60">
                <h2 className="font-display flex items-baseline gap-3 text-base font-bold tracking-[0.06em] uppercase">
                  <Numeral n={fork ? 7 : 6} className="text-dim" />
                  {fork ? "Then: repay and close, or liquidation" : "Then: top up and repay, or let it lapse"}
                </h2>
              </li>
            )}
          </ol>

          {over && (
            <section className="leaf border-tide/50 p-5">
              <h2 className="font-display text-base font-bold tracking-[0.06em] uppercase">
                {run.stage === "closed" ? `Agreement #${id} is repaid and closed` : `Agreement #${id} is liquidated`}
              </h2>
              <dl className="mt-4 grid grid-cols-3 gap-4 border-t border-crease pt-4">
                {[
                  ["Transactions you signed", sent.data === undefined ? "…" : String(sent.data)],
                  ["Bits made public", String(bits)],
                  ["Loan amounts made public", "0"],
                ].map(([k, v]) => (
                  <div key={k}>
                    <dt className="text-[11px] tracking-[0.14em] text-dim uppercase">{k}</dt>
                    <dd className="font-display mt-1 text-3xl font-extrabold text-peach">{v}</dd>
                  </div>
                ))}
              </dl>
              <div className="mt-5 flex flex-wrap items-center gap-3">
                <Link href={`/app/a/${id}`} className="cx-btn h-11">
                  Open agreement #{id}
                </Link>
                <button type="button" className="cx-btn cx-btn-solid h-11" onClick={reset}>
                  <PlayIcon size={14} weight="fill" />
                  Run it again with new wallets
                </button>
              </div>
              <p className="mt-4 text-xs text-dim">
                {run.stage === "closed" ? "Next time, do nothing at the margin call to watch the liquidation." : "Next time, top up at the margin call to watch the cure and the repayment."}
              </p>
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
          {a ? (
            <>
              <SealedBook key={`${id}:${run.stage ?? ""}`} a={a} price={price.data?.usd} live readers={readers} />
              <PublicTimeline id={String(id)} />
            </>
          ) : (
            <section className="leaf p-5 md:p-6">
              <h2 className="font-display text-sm font-bold tracking-[0.12em] uppercase">Encrypted terms and balances</h2>
              <p className="mt-3 max-w-[56ch] text-sm text-paper/70">
                Once the loan is open, its terms and balances appear here as ciphertexts. Decrypt them with the lender or borrower key in this tab, or as the
                public demo auditor, and watch every transaction land in the public record below.
              </p>
              <dl className="mt-5 grid grid-cols-2 gap-x-6 gap-y-4 sm:grid-cols-3">
                {["Principal", "Fee", "Debt now", "Collateral", "Call line", "Liquidation line"].map((label) => (
                  <div key={label}>
                    <dt className="text-[11px] tracking-[0.14em] text-dim uppercase">{label}</dt>
                    <dd className="sealed mt-1 text-[15px]">0x•••••••</dd>
                  </div>
                ))}
              </dl>
            </section>
          )}
        </div>
      </div>
    </div>
  );
}

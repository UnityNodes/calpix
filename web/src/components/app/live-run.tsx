"use client";

import Link from "next/link";
import { ArrowUpRightIcon, CheckIcon, CircleNotchIcon, KeyIcon, PlayIcon, XIcon } from "@phosphor-icons/react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useMemo, useState } from "react";
import { privateKeyToAddress } from "viem/accounts";
import { DitherGlyph } from "@/components/bit/glyph";
import { publicBit } from "@/components/bit/status-bit";
import { PublicTimeline } from "@/components/app/public-timeline";
import { SealedBook } from "@/components/app/sealed-book";
import { StatusStrip, statusLabel, statusTone } from "@/components/app/status-strip";
import { ZamaNotice } from "@/components/app/zama-notice";
import { Numeral } from "@/components/glyphs";
import { publicClient, readPrice } from "@/lib/chain";
import { EXPLORER } from "@/lib/config";
import { dollars, short } from "@/lib/format";
import { useAgreement } from "@/lib/hooks";
import { FLOW, walletsOf, type Action, type Item } from "@/lib/self-run";
import { useSelfRun } from "@/lib/use-self-run";

type Row = { action: Action; title: string; button: string; about: string; takes: string };
type Pool = { open: boolean; count: number } | { offline: true; error: string };

const POOL_POLL_MS = 30_000;
const ENDED = ["closed", "liquidated"];
const BIT_STEPS = ["settle", "seize"];
const TX_HASH = /^0x[0-9a-f]{64}$/i;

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

async function readPool(): Promise<Pool> {
  const res = await fetch("/api/live/grant", { cache: "no-store" });
  const body = await res.json();
  if (!res.ok && res.status !== 503) throw new Error("pool");
  return body;
}

function useNow() {
  const [now, setNow] = useState(() => Math.floor(Date.now() / 1000));
  useEffect(() => {
    const t = setInterval(() => setNow(Math.floor(Date.now() / 1000)), 1000);
    return () => clearInterval(t);
  }, []);
  return now;
}

function Items({ items }: { items: Item[] }) {
  return (
    <ul className="mt-4 grid gap-2.5 border-t border-crease pt-4 text-[13px]" aria-live="polite">
      {items.map((i) => (
        <li key={i.key} className="grid grid-cols-[1rem_minmax(0,1fr)_auto] items-start gap-x-2.5 gap-y-1">
          <span className="mt-0.5">
            {i.state === "running" && <CircleNotchIcon size={14} className="animate-spin text-peach" />}
            {i.state === "done" && <CheckIcon size={14} weight="bold" className="text-tide" />}
            {i.state === "failed" && <XIcon size={14} weight="bold" className="text-coral" />}
            {i.state === "todo" && <span className="block size-2 translate-x-[3px] translate-y-[3px] border border-crease" />}
          </span>
          <span className={i.state === "failed" ? "text-coral" : i.state === "todo" ? "text-dim" : "text-paper/90"}>{i.label}</span>
          {i.hash && TX_HASH.test(i.hash) ? (
            <a href={`${EXPLORER}/tx/${i.hash}`} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 font-mono text-[11px] text-dim hover:text-peach">
              {i.hash.slice(0, 10)}
              <ArrowUpRightIcon size={11} />
            </a>
          ) : (
            <span />
          )}
          {i.said && <p className="col-span-2 col-start-2 max-w-[58ch] text-xs text-paper/65">{i.said}</p>}
        </li>
      ))}
    </ul>
  );
}

function Tag({ tone, children }: { tone: string; children: React.ReactNode }) {
  return <span className={`font-mono text-[10px] tracking-[0.16em] uppercase ${tone}`}>{children}</span>;
}

export function LiveRun() {
  const qc = useQueryClient();
  const now = useNow();
  const { run, busy, act, reset } = useSelfRun();
  const pool = useQuery({ queryKey: ["live-pool"], queryFn: readPool, refetchInterval: POOL_POLL_MS });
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
      { label: "lender", wallet: wallets.lender },
      { label: "borrower", wallet: wallets.borrower },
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
  const unavailable = pool.data && ("offline" in pool.data ? pool.data.error : pool.data.open ? null : "The demo is out of test BNB right now.");

  const button = (row: Row, solid = true) => (
    <button type="button" className={`cx-btn ${solid ? "cx-btn-solid" : ""} h-11`} disabled={Boolean(busy) || !isNext(row.action)} onClick={() => act(row.action)}>
      <PlayIcon size={14} weight="fill" />
      {run.error && run.steps[row.action] ? "Try this step again" : row.button}
      <span className="font-mono text-[11px] font-normal opacity-70">{row.takes}</span>
    </button>
  );

  return (
    <div className="grid gap-8">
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
          {run.stage === null && unavailable && (
            <p className="leaf border-peach/50 p-4 text-sm text-peach">
              {unavailable}{" "}
              <Link href="/app" className="underline underline-offset-4">
                Open a recorded run
              </Link>
            </p>
          )}
          <ol className="grid gap-3">
            {rows.map((row, i) => {
              const items = run.steps[row.action];
              const running = busy === row.action;
              const failed = Boolean(run.error) && Boolean(items?.some((x) => x.state === "failed"));
              const finished = Boolean(items) && !running && !failed;
              const next = isNext(row.action);
              return (
                <li key={row.action} className={`leaf p-5 ${next || running ? "border-peach/60" : ""} ${!items && !next ? "opacity-60" : ""}`}>
                  <div className="flex items-baseline justify-between gap-3">
                    <h2 className="font-display flex items-baseline gap-3 text-base font-bold tracking-[0.06em] uppercase">
                      <Numeral n={i + 1} className={finished ? "text-tide" : next || running ? "text-peach" : "text-dim"} />
                      {row.title}
                    </h2>
                    {running && <Tag tone="text-peach">Running</Tag>}
                    {finished && <Tag tone="text-tide">Done</Tag>}
                    {failed && <Tag tone="text-coral">Stopped</Tag>}
                  </div>
                  <p className="mt-2 max-w-[60ch] text-sm text-paper/70">{row.about}</p>
                  {items && <Items items={items} />}
                  {failed && <p className="mt-3 text-sm text-coral">{run.error} Finished parts are kept: the step picks up where it stopped.</p>}
                  {next && !running && <div className="mt-4">{button(row)}</div>}
                </li>
              );
            })}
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

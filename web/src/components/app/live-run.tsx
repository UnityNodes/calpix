"use client";

import Link from "next/link";
import { ArrowUpRightIcon, CheckIcon, CircleNotchIcon, PlayIcon, XIcon } from "@phosphor-icons/react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { DitherGlyph } from "@/components/bit/glyph";
import { publicBit } from "@/components/bit/status-bit";
import { PublicTimeline } from "@/components/app/public-timeline";
import { SealedBook } from "@/components/app/sealed-book";
import { StatusStrip, statusLabel, statusTone } from "@/components/app/status-strip";
import { Numeral } from "@/components/glyphs";
import { readPrice } from "@/lib/chain";
import { EXPLORER } from "@/lib/config";
import { dollars } from "@/lib/format";
import { useAgreement } from "@/lib/hooks";

type Action = "start" | "fund" | "check" | "drop" | "topup" | "lapse" | "repay";
type Item = { key: string; label: string; state: "todo" | "running" | "done" | "failed"; hash?: string; said?: string };
type View = {
  stage: string | null;
  id: number | null;
  busy: string | null;
  mine: boolean;
  error: string | null;
  cureDeadline: number | null;
  steps: Array<{ action: string; items: Item[] }>;
  next: string[];
  blocked: string | null;
  count: number;
};
type Offline = { offline: true; error: string };
type Row = { action: Action; title: string; button: string; about: string; takes: string };

const BUSY_POLL_MS = 1500;
const LIVE_POLL_MS = 4000;
const IDLE_POLL_MS = 12_000;
const ENDED = ["closed", "liquidated", "cancelled", "stuck"];
const BIT_STEPS = ["settle", "seize"];
const HOUSEKEEPING = "reset";

const OPENING: Row[] = [
  {
    action: "start",
    title: "Open the loan",
    button: "Open the loan",
    about: "The lender offers 10 cUSDC against cWBNB: opening ratio 174%, call line 153%, liquidation line 143%. Every one of those numbers is encrypted before it leaves the lender.",
    takes: "about 10 s",
  },
  {
    action: "fund",
    title: "Post collateral and draw",
    button: "Post collateral and draw",
    about: "The borrower locks 0.03 cWBNB and takes the loan. The escrow compares the two without seeing either amount.",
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
  about: "The borrower adds 0.004 cWBNB and proves the cure with a new check.",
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
  about: "The borrower repays 10.10 cUSDC. One public bit says the debt is zero and the collateral goes back.",
  takes: "about 15 s",
};

async function readLive(): Promise<View | Offline> {
  const res = await fetch("/api/live", { cache: "no-store" });
  const body = await res.json();
  if (!res.ok && res.status !== 503) throw new Error("live");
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
          {i.hash ? (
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
  const [refusal, setRefusal] = useState<string | null>(null);
  const { data, isLoading, isError } = useQuery({
    queryKey: ["live"],
    queryFn: readLive,
    refetchInterval: (q) => {
      const v = q.state.data;
      if (!v || "offline" in v) return IDLE_POLL_MS;
      if (v.busy) return BUSY_POLL_MS;
      return v.stage !== null && !ENDED.includes(v.stage) ? LIVE_POLL_MS : IDLE_POLL_MS;
    },
  });
  const act = useMutation({
    mutationFn: async (action: string) => {
      const res = await fetch("/api/live", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ action }) });
      const body = await res.json();
      if (!res.ok) throw new Error(body.error ?? "The step was refused. Try again.");
      return body as View;
    },
    onMutate: () => setRefusal(null),
    onSuccess: (view) => qc.setQueryData(["live"], view),
    onError: (e) => {
      setRefusal(e.message);
      qc.invalidateQueries({ queryKey: ["live"] });
    },
  });

  const view = data && !("offline" in data) ? data : null;
  const offline = data && "offline" in data ? data : null;
  const over = view ? view.stage !== null && ENDED.includes(view.stage) : false;
  const shown = view && (view.mine || !over) ? view : null;
  const id = shown?.id ?? null;
  const beat = `${view?.busy ?? ""}:${view?.stage ?? ""}:${view?.steps.reduce((n, s) => n + s.items.filter((i) => i.state === "done").length, 0) ?? 0}`;

  useEffect(() => {
    qc.invalidateQueries({ queryKey: ["agreement"] });
    qc.invalidateQueries({ queryKey: ["timeline"] });
    qc.invalidateQueries({ queryKey: ["price"] });
  }, [beat, qc]);

  const agreement = useAgreement(BigInt(id ?? 0));
  const a = id && agreement.data && agreement.data.status !== "None" ? agreement.data : null;
  const price = useQuery({
    queryKey: ["price", a?.priceFeed],
    enabled: Boolean(a),
    refetchInterval: 10_000,
    queryFn: () => readPrice(a!.priceFeed),
  });

  const status = a?.status ?? "None";
  const bit = publicBit(status);
  const stepOf = (action: string) => shown?.steps.find((s) => s.action === action);
  const took = stepOf("lapse") ? "lapse" : stepOf("topup") ? "topup" : null;
  const rows: Row[] = [...OPENING, ...(took === "lapse" ? [LAPSE] : took === "topup" ? [TOP_UP, REPAY] : [])];
  const fork = shown && !took && shown.stage === "called";
  const pressable = (action: string) => Boolean(view?.next.includes(action)) && !act.isPending && !view?.busy;
  const left = shown?.cureDeadline ? shown.cureDeadline - now : null;
  const done = shown?.steps.flatMap((s) => (s.action === "cleanup" ? [] : s.items)).filter((i) => i.state === "done") ?? [];
  const sent = done.filter((i) => i.hash && i.key !== HOUSEKEEPING).length;
  const bits = done.filter((i) => BIT_STEPS.includes(i.key)).length;
  const fresh = !shown || shown.stage === null || over;
  const startLabel = over && view?.mine ? "Run it again" : OPENING[0].button;

  const button = (row: Row, solid = true) => (
    <button
      type="button"
      className={`cx-btn ${solid ? "cx-btn-solid" : ""} h-11`}
      disabled={!pressable(row.action)}
      onClick={() => act.mutate(row.action)}
    >
      <PlayIcon size={14} weight="fill" />
      {shown?.error && stepOf(row.action) ? "Try this step again" : row.button}
      <span className="font-mono text-[11px] font-normal opacity-70">{row.takes}</span>
    </button>
  );

  return (
    <div className="grid gap-8">
      <div className="leaf grid items-stretch overflow-hidden md:grid-cols-[1fr_minmax(0,24rem)]">
        <div className="p-6 md:p-10">
          <p className="font-mono text-[11px] tracking-[0.24em] text-dim uppercase">Live run · BSC testnet · no wallet</p>
          <h1 className="font-display mt-3 text-[clamp(1.9rem,6.5vw,3.6rem)] leading-[1.02] font-extrabold text-peach uppercase">Walk a loan from offer to margin call</h1>
          <p className="mt-5 max-w-[52ch] text-sm text-paper/75">
            Six buttons, about three minutes. Each one sends real transactions from two demo wallets, a lender and a borrower, that sign on this server. After the
            margin call you choose how it ends.
          </p>
          <p className="mt-3 max-w-[52ch] text-xs text-dim">
            One run at a time. The amounts named in the steps are what the demo wallets send; on chain they are ciphertexts, and you can decrypt them here as the
            public demo auditor.
          </p>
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
      <StatusStrip status={status} />

      {isLoading && <div className="skeleton h-40" />}
      {(isError || offline) && (
        <p className="leaf p-5 text-sm text-coral">
          {offline?.error ?? "The live run did not answer just now."}{" "}
          <Link href="/app" className="text-peach underline underline-offset-4">
            Open a recorded run
          </Link>
        </p>
      )}

      {view && (
        <div className="grid gap-6 lg:grid-cols-2">
          <div className="grid content-start gap-3">
            {view.blocked && <p className="leaf border-peach/50 p-4 text-sm text-peach">{view.blocked}</p>}
            {refusal && <p className="leaf border-coral/60 p-4 text-sm text-coral">{refusal}</p>}
            <ol className="grid gap-3">
              {rows.map((row, i) => {
                const step = stepOf(row.action);
                const running = shown?.busy === row.action;
                const failed = Boolean(shown?.error) && Boolean(step?.items.some((x) => x.state === "failed"));
                const finished = Boolean(step) && !running && !failed;
                const next = fresh ? row.action === "start" : view.next.includes(row.action);
                return (
                  <li key={row.action} className={`leaf p-5 ${next || running ? "border-peach/60" : ""} ${!step && !next ? "opacity-60" : ""}`}>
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
                    {step && <Items items={step.items} />}
                    {failed && (
                      <p className="mt-3 text-sm text-coral">
                        {shown?.error} {next ? "Nothing is lost: the step picks up where it stopped." : "Stop this run below and start a new one."}
                      </p>
                    )}
                    {next && !running && <div className="mt-4">{button(row)}</div>}
                  </li>
                );
              })}
              {fork && (
                <li className="leaf border-peach/60 p-5">
                  <h2 className="font-display flex items-baseline gap-3 text-base font-bold tracking-[0.06em] uppercase">
                    <Numeral n={5} className="text-peach" />
                    Your call
                  </h2>
                  <p className="mt-2 max-w-[60ch] text-sm text-paper/70">
                    The margin call is public. What the borrower does next is up to you. Top up 0.004 cWBNB and prove the cure with a new check, or stay silent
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
                    <Numeral n={fork ? 6 : 5} className="text-dim" />
                    {fork ? "Then: repay and close, or liquidation" : "Then: top up and repay, or let it lapse"}
                  </h2>
                </li>
              )}
            </ol>

            {shown && over && (
              <section className="leaf border-tide/50 p-5">
                <h2 className="font-display text-base font-bold tracking-[0.06em] uppercase">
                  {shown.stage === "closed" && `Agreement #${id} is repaid and closed`}
                  {shown.stage === "liquidated" && `Agreement #${id} is liquidated`}
                  {shown.stage === "cancelled" && "This run was stopped and its agreement closed"}
                  {shown.stage === "stuck" && "This run could not be closed on its own"}
                </h2>
                {(shown.stage === "closed" || shown.stage === "liquidated") && (
                  <dl className="mt-4 grid grid-cols-3 gap-4 border-t border-crease pt-4">
                    {[
                      ["Transactions sent", String(sent)],
                      ["Bits made public", String(bits)],
                      ["Amounts made public", "0"],
                    ].map(([k, v]) => (
                      <div key={k}>
                        <dt className="text-[11px] tracking-[0.14em] text-dim uppercase">{k}</dt>
                        <dd className="font-display mt-1 text-3xl font-extrabold text-peach">{v}</dd>
                      </div>
                    ))}
                  </dl>
                )}
                <div className="mt-5 flex flex-wrap items-center gap-3">
                  {id && (
                    <Link href={`/app/a/${id}`} className="cx-btn h-11">
                      Open agreement #{id}
                    </Link>
                  )}
                  <button type="button" className="cx-btn cx-btn-solid h-11" disabled={!pressable("start")} onClick={() => act.mutate("start")}>
                    <PlayIcon size={14} weight="fill" />
                    {startLabel}
                  </button>
                </div>
                {(shown.stage === "closed" || shown.stage === "liquidated") && (
                  <p className="mt-4 text-xs text-dim">
                    {shown.stage === "closed" ? "Next time, do nothing at the margin call to watch the liquidation." : "Next time, top up at the margin call to watch the cure and the repayment."}
                  </p>
                )}
              </section>
            )}

            {view.next.includes("abandon") && (
              <p className="text-xs text-dim">
                A run left alone for four minutes closes itself so the next visitor can start.{" "}
                <button type="button" className="underline underline-offset-4 hover:text-paper" disabled={act.isPending} onClick={() => act.mutate("abandon")}>
                  Stop this run now
                </button>
              </p>
            )}
            {view.busy === "cleanup" && <p className="text-xs text-dim">The unfinished agreement is being closed. A new run can start in under a minute.</p>}
          </div>

          <div className="grid content-start gap-6">
            {a ? (
              <>
                <SealedBook key={`${id}:${shown?.stage ?? ""}`} a={a} price={price.data?.usd} live />
                <PublicTimeline id={String(id)} />
              </>
            ) : (
              <section className="leaf p-5 md:p-6">
                <h2 className="font-display text-sm font-bold tracking-[0.12em] uppercase">Encrypted terms and balances</h2>
                <p className="mt-3 max-w-[56ch] text-sm text-paper/70">
                  Once the loan is open, its terms and balances appear here as ciphertexts. One button decrypts them through Zama&apos;s KMS as the public demo
                  auditor, and every transaction lands in the public record below it.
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
      )}
    </div>
  );
}

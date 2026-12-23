"use client";

import Link from "next/link";
import { ArrowUpRightIcon } from "@phosphor-icons/react";
import { useQuery } from "@tanstack/react-query";
import { useParams } from "next/navigation";
import { useAccount } from "wagmi";
import { useEffect, useState } from "react";
import { Actions } from "@/components/app/actions";
import { DitherGlyph } from "@/components/bit/glyph";
import { publicBit } from "@/components/bit/status-bit";
import { DemoPrice } from "@/components/app/demo-price";
import { PublicTimeline } from "@/components/app/public-timeline";
import { SealedBook } from "@/components/app/sealed-book";
import { StatusStrip, statusLabel, statusTone } from "@/components/app/status-strip";
import { readFeedOwner, readPrice } from "@/lib/chain";
import { DEMO_AUDITOR, EXPLORER, TOKENS, feedInfo } from "@/lib/config";
import { day, dollars, duration, pct, short } from "@/lib/format";
import { useAgreement } from "@/lib/hooks";

const ZERO = "0x0000000000000000000000000000000000000000";

function useNow() {
  const [now, setNow] = useState(() => Math.floor(Date.now() / 1000));
  useEffect(() => {
    const t = setInterval(() => setNow(Math.floor(Date.now() / 1000)), 1000);
    return () => clearInterval(t);
  }, []);
  return now;
}

function Addr({ value }: { value: string }) {
  return (
    <a href={`${EXPLORER}/address/${value}`} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 font-mono text-[13px] hover:text-peach">
      {short(value)}
      <ArrowUpRightIcon size={11} />
    </a>
  );
}

export default function AgreementPage() {
  const params = useParams<{ id: string }>();
  const id = /^\d{1,9}$/.test(params.id) ? BigInt(params.id) : 0n;
  const { data: a, isLoading, error } = useAgreement(id);
  const now = useNow();
  const { address } = useAccount();
  const [read, setRead] = useState<{ ratio: number | null; callBps: number } | null>(null);
  const price = useQuery({
    queryKey: ["price", a?.priceFeed],
    enabled: Boolean(a),
    refetchInterval: 10_000,
    queryFn: () => readPrice(a!.priceFeed),
  });
  const demoOwner = useQuery({
    queryKey: ["feed-owner", a?.priceFeed],
    enabled: Boolean(a),
    queryFn: async () => (await readFeedOwner(a!.priceFeed)) ?? null,
  });

  if (isLoading) return <div className="skeleton h-64" />;
  if (!a && error) return <p className="text-coral">The chain did not answer just now. Reload the page in a few seconds.</p>;
  if (!a || a.status === "None")
    return (
      <p className="text-coral">
        Agreement #{params.id} was not found on the escrow.{" "}
        <Link href="/app" className="text-peach underline underline-offset-4">
          See all agreements
        </Link>
      </p>
    );

  const feed = feedInfo(a.priceFeed);
  const bit = publicBit(a.status);
  const left = a.cureDeadline - now;
  const ended = a.status === "Liquidated" || a.status === "Closed";
  const pub: Array<[string, React.ReactNode]> = [
    ["Lender", <Addr key="l" value={a.lender} />],
    ["Borrower", <Addr key="b" value={a.borrower} />],
    [
      "Auditor",
      a.auditor.account !== ZERO ? (
        <span key="a">
          <Addr value={a.auditor.account} /> <span className="text-xs text-dim">until {day(a.auditor.until)}</span>
        </span>
      ) : a.auditor.proposed !== ZERO ? (
        <span key="a">
          <Addr value={a.auditor.proposed} /> <span className="text-xs text-dim">proposed, needs the borrower</span>
        </span>
      ) : (
        <span key="a" className="text-dim">None</span>
      ),
    ],
    ["Collateral", TOKENS[a.collateralToken.toLowerCase()]?.label ?? short(a.collateralToken)],
    ["Loan in", TOKENS[a.debtToken.toLowerCase()]?.label ?? short(a.debtToken)],
    [
      ended ? "Price now, after the loan ended" : "Price now",
      <span key="p">
        {price.data ? dollars(price.data.usd) : "…"} <span className="text-xs text-dim">{feed.label}</span>
      </span>,
    ],
    ["Time to top up after a call", duration(a.cureWindow)],
    [
      "Term",
      a.dueAt ? `${duration(a.term)}, due ${day(a.dueAt)}` : `${duration(a.term)} from the draw`,
    ],
    ["Oldest price accepted", duration(a.maxPriceAge)],
    ["Penalty", pct(a.penaltyBps)],
    ["Terms accepted", a.accepted ? "Yes" : "Not yet"],
  ];

  return (
    <div className="grid gap-8">
      <div className="leaf grid items-stretch overflow-hidden md:grid-cols-[1fr_minmax(0,24rem)]">
        <div className="p-6 md:p-10">
          <p className="font-mono text-[11px] tracking-[0.24em] text-dim uppercase">Agreement</p>
          <h1 className="font-display mt-2 text-[clamp(3rem,9vw,6rem)] leading-none font-extrabold">#{a.id.toString()}</h1>
          <p className={`font-display mt-4 text-2xl font-bold uppercase ${statusTone(a.status)}`}>{statusLabel(a.status)}</p>
          {a.status === "MarginCall" && (
            <p className="mt-2 font-mono text-sm text-coral">{left > 0 ? `time to top up ends in ${duration(left)}` : "time to top up is over, check again"}</p>
          )}
          <p className="mt-5 max-w-[46ch] text-sm text-paper/70">
            {read?.ratio != null
              ? `Unsealed in this browser: ratio ${(read.ratio * 100).toFixed(1)}% against a call line of ${pct(read.callBps)}. The chain holds only the public status bit.`
              : "Everyone sees the status and its public bit. The amounts and ratios behind them stay encrypted; only the lender, the borrower and their auditor can decrypt them below."}
          </p>
          {!address && a.auditor.account.toLowerCase() === DEMO_AUDITOR.address.toLowerCase() && (
            <p className="mt-3 max-w-[46ch] text-sm text-peach">
              <a href="#book" className="underline underline-offset-4">
                No wallet? Decrypt this one as the public demo auditor.
              </a>
            </p>
          )}
        </div>
        <div className="relative flex flex-col justify-between border-t border-crease bg-ink/60 p-6 md:border-t-0 md:border-l">
          <p className="font-mono text-[11px] tracking-[0.2em] text-dim uppercase">What the chain shows</p>
          <DitherGlyph text={bit.text} tone={bit.tone} cell={5} className="my-4 h-32 w-full md:h-56" label={`public bit ${bit.text}, ${bit.says}`} />
          <p className="font-mono text-[12px] text-dim">public bit {bit.text}: {bit.says}</p>
        </div>
      </div>
      <StatusStrip status={a.status} />

      <div className="grid gap-6 lg:grid-cols-[1fr_22rem]">
        <div className="grid content-start gap-6">
          <SealedBook key={address ?? "no-wallet"} a={a} price={price.data?.usd} onRead={(ratio, callBps) => setRead({ ratio, callBps })} />
          <section className="leaf p-5 md:p-6">
            <h2 className="font-display text-sm font-bold tracking-[0.12em] uppercase">Public record</h2>
            <dl className="mt-5 grid gap-x-6 gap-y-4 sm:grid-cols-2">
              {pub.map(([k, v]) => (
                <div key={k}>
                  <dt className="text-[11px] tracking-[0.14em] text-dim uppercase">{k}</dt>
                  <dd className="mt-1 text-sm">{v}</dd>
                </div>
              ))}
            </dl>
          </section>
          <PublicTimeline id={a.id.toString()} />
        </div>
        <aside className="grid content-start gap-4">
          <section className="leaf p-5">
            <Actions a={a} now={now} />
          </section>
          {feed.demo && <DemoPrice feed={a.priceFeed} owner={demoOwner.data ?? undefined} current={price.data?.usd} />}
        </aside>
      </div>
    </div>
  );
}

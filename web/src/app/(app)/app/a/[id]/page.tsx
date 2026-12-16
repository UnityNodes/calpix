"use client";

import { ArrowUpRightIcon } from "@phosphor-icons/react";
import { useQuery } from "@tanstack/react-query";
import { useParams } from "next/navigation";
import { useEffect, useState } from "react";
import { Actions } from "@/components/app/actions";
import { DemoPrice } from "@/components/app/demo-price";
import { SealedBook } from "@/components/app/sealed-book";
import { Scale, tiltFor } from "@/components/app/scale";
import { StatusStrip, statusLabel, statusTone } from "@/components/app/status-strip";
import { feedAbi } from "@/lib/abi";
import { publicClient, readPrice } from "@/lib/chain";
import { ADDR, EXPLORER, FEEDS, TOKENS } from "@/lib/config";
import { dollars, duration, pct, short } from "@/lib/format";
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
  const id = BigInt(params.id);
  const { data: a, isLoading, error } = useAgreement(id);
  const now = useNow();
  const [read, setRead] = useState<{ ratio: number | null; callBps: number } | null>(null);
  const price = useQuery({
    queryKey: ["price", a?.priceFeed],
    enabled: Boolean(a),
    refetchInterval: 10_000,
    queryFn: () => readPrice(a!.priceFeed),
  });
  const demoOwner = useQuery({
    queryKey: ["demo-owner"],
    queryFn: () => publicClient.readContract({ address: ADDR.demoFeed, abi: feedAbi, functionName: "owner" }),
  });

  if (isLoading) return <div className="skeleton h-64" />;
  if (error || !a || a.status === "None") return <p className="text-coral">Agreement #{params.id} was not found on the escrow.</p>;

  const feed = FEEDS[a.priceFeed.toLowerCase()];
  const left = a.cureDeadline - now;
  const pub: Array<[string, React.ReactNode]> = [
    ["Lender", <Addr key="l" value={a.lender} />],
    ["Borrower", <Addr key="b" value={a.borrower} />],
    [
      "Auditor",
      a.auditor.account !== ZERO ? (
        <span key="a">
          <Addr value={a.auditor.account} /> <span className="text-xs text-dim">until {new Date(a.auditor.until * 1000).toLocaleDateString("en-GB")}</span>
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
      "Price",
      <span key="p">
        {price.data ? dollars(price.data.usd) : "…"} <span className="text-xs text-dim">{feed?.label ?? short(a.priceFeed)}</span>
      </span>,
    ],
    ["Cure window", duration(a.cureWindow)],
    ["Penalty", pct(a.penaltyBps)],
    ["Terms accepted", a.accepted ? "Yes" : "Not yet"],
  ];

  return (
    <div className="grid gap-8">
      <div className="leaf grid items-center gap-6 overflow-hidden p-6 md:grid-cols-[1fr_minmax(0,26rem)] md:p-10">
        <div>
          <p className="font-mono text-[12px] tracking-[0.2em] text-dim uppercase">Agreement</p>
          <h1 className="font-display mt-2 text-[clamp(3rem,9vw,6rem)] leading-none font-extrabold">#{a.id.toString()}</h1>
          <p className={`font-display mt-4 text-2xl font-bold uppercase ${statusTone(a.status)}`}>{statusLabel(a.status)}</p>
          {a.status === "MarginCall" && (
            <p className="mt-2 font-mono text-sm text-coral">{left > 0 ? `cure window ends in ${duration(left)}` : "cure window over, check again"}</p>
          )}
          <p className="mt-5 max-w-[46ch] text-sm text-paper/70">
            {read?.ratio != null
              ? `Unsealed in this browser: ratio ${(read.ratio * 100).toFixed(1)}% against a call line of ${pct(read.callBps)}. The scale shows it; the chain does not.`
              : "The scale leans by status only. Unseal the book to weigh it by the real, encrypted ratio."}
          </p>
        </div>
        <Scale status={a.status} tilt={tiltFor(a.status, read?.ratio, read?.callBps)} className="w-full" />
      </div>
      <StatusStrip status={a.status} />

      <div className="grid gap-6 lg:grid-cols-[1fr_22rem]">
        <div className="grid content-start gap-6">
          <SealedBook a={a} price={price.data?.usd} onRead={(ratio, callBps) => setRead({ ratio, callBps })} />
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
        </div>
        <aside className="grid content-start gap-4">
          <section className="leaf p-5">
            <Actions a={a} now={now} />
          </section>
          {feed?.demo && <DemoPrice owner={demoOwner.data} current={price.data?.usd} />}
        </aside>
      </div>
    </div>
  );
}

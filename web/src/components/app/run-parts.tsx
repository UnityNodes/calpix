"use client";

import Link from "next/link";
import { ArrowUpRightIcon, CheckIcon, CircleNotchIcon, PlayIcon, XIcon } from "@phosphor-icons/react";
import { useQuery } from "@tanstack/react-query";
import { useEffect, useState, type ReactNode } from "react";
import { Numeral } from "@/components/glyphs";
import { EXPLORER } from "@/lib/config";
import type { Item } from "@/lib/run-kit";

export type RunRow<A extends string> = { action: A; title: string; button: string; about: string; takes: string };
type Pool = { open: boolean; count: number } | { offline: true; error: string };

const POOL_POLL_MS = 30_000;
const TX_HASH = /^0x[0-9a-f]{64}$/i;
const TABS = [
  { href: "/app/live", title: "One loan", body: "Margin call, then cure or liquidation" },
  { href: "/app/live/cap", title: "Two lenders, one cap", body: "The check that needs FHE" },
];

async function readPool(): Promise<Pool> {
  const res = await fetch("/api/live/grant", { cache: "no-store" });
  const body = await res.json();
  if (!res.ok && res.status !== 503) throw new Error("pool");
  return body;
}

export function usePoolNotice() {
  const pool = useQuery({ queryKey: ["live-pool"], queryFn: readPool, refetchInterval: POOL_POLL_MS });
  if (!pool.data) return null;
  if ("offline" in pool.data) return pool.data.error;
  return pool.data.open ? null : "The demo is out of test BNB right now.";
}

export function useNow() {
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

function Tag({ tone, children }: { tone: string; children: ReactNode }) {
  return <span className={`font-mono text-[10px] tracking-[0.16em] uppercase ${tone}`}>{children}</span>;
}

export function RunTabs({ here }: { here: string }) {
  return (
    <nav aria-label="Live runs" className="-mb-2 grid gap-px border border-crease bg-crease sm:grid-cols-2">
      {TABS.map((t) => (
        <Link
          key={t.href}
          href={t.href}
          aria-current={t.href === here ? "page" : undefined}
          className={`px-5 py-3.5 ${t.href === here ? "bg-leaf" : "bg-ink hover:bg-leaf/60"}`}
        >
          <span className={`font-display block text-sm font-bold uppercase ${t.href === here ? "text-peach" : "text-paper/80"}`}>{t.title}</span>
          <span className="mt-0.5 block text-xs text-dim">{t.body}</span>
        </Link>
      ))}
    </nav>
  );
}

export function PoolNotice({ text }: { text: string | null }) {
  if (!text) return null;
  return (
    <p className="leaf border-peach/50 p-4 text-sm text-peach">
      {text}{" "}
      <Link href="/app" className="underline underline-offset-4">
        Open a recorded run
      </Link>
    </p>
  );
}

type ButtonProps = { row: RunRow<string>; solid?: boolean; disabled: boolean; retry: boolean; onRun: () => void };

export function RunButton({ row, solid = true, disabled, retry, onRun }: ButtonProps) {
  return (
    <button type="button" className={`cx-btn ${solid ? "cx-btn-solid" : ""} h-11`} disabled={disabled} onClick={onRun}>
      <PlayIcon size={14} weight="fill" />
      {retry ? "Try this step again" : row.button}
      <span className="font-mono text-[11px] font-normal opacity-70">{row.takes}</span>
    </button>
  );
}

type StepProps = { n: number; row: RunRow<string>; items?: Item[]; running: boolean; next: boolean; error: string | null; button: ReactNode };

export function RunStep({ n, row, items, running, next, error, button }: StepProps) {
  const failed = Boolean(error) && Boolean(items?.some((x) => x.state === "failed"));
  const finished = Boolean(items) && !running && !failed;
  return (
    <li className={`leaf p-5 ${next || running ? "border-peach/60" : ""} ${!items && !next ? "opacity-60" : ""}`}>
      <div className="flex items-baseline justify-between gap-3">
        <h2 className="font-display flex items-baseline gap-3 text-base font-bold tracking-[0.06em] uppercase">
          <Numeral n={n} className={finished ? "text-tide" : next || running ? "text-peach" : "text-dim"} />
          {row.title}
        </h2>
        {running && <Tag tone="text-peach">Running</Tag>}
        {finished && <Tag tone="text-tide">Done</Tag>}
        {failed && <Tag tone="text-coral">Stopped</Tag>}
      </div>
      <p className="mt-2 max-w-[60ch] text-sm text-paper/70">{row.about}</p>
      {items && <Items items={items} />}
      {failed && <p className="mt-3 text-sm text-coral">{error} Finished parts are kept: the step picks up where it stopped.</p>}
      {next && !running && <div className="mt-4">{button}</div>}
    </li>
  );
}

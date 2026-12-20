"use client";

import { ArrowUpRightIcon } from "@phosphor-icons/react";
import { useQuery } from "@tanstack/react-query";
import { ADDR, EXPLORER } from "@/lib/config";

type Entry = { block: number; time: number; tx: string; event: string; says: string };

export function PublicTimeline({ id }: { id: string }) {
  const { data, isLoading, isError } = useQuery({
    queryKey: ["timeline", id],
    refetchInterval: 15_000,
    queryFn: async () => {
      const res = await fetch(`/api/timeline/${id}`);
      if (!res.ok) throw new Error("timeline");
      return (await res.json()) as { entries: Entry[]; complete: boolean; scannedTo: number };
    },
  });
  const entries = data?.entries;
  const explorerLink = (
    <a href={`${EXPLORER}/address/${ADDR.escrow}#events`} target="_blank" rel="noreferrer" className="underline">
      the contract&apos;s events on BscScan
    </a>
  );
  return (
    <section className="leaf p-5 md:p-6">
      <h2 className="font-display text-sm font-bold tracking-[0.12em] uppercase">What the chain saw</h2>
      <p className="mt-2 max-w-[60ch] text-xs text-dim">
        Every transaction of this agreement, as anyone can read it. No wallet needed: open a link and compare.
      </p>
      {isLoading && <div className="skeleton mt-5 h-24" />}
      {isError && <p className="mt-5 text-sm text-coral">The public record could not be read right now. Reload to try again, or open {explorerLink}.</p>}
      {data && !data.complete && (
        <p className="mt-5 text-sm text-coral">
          Shown up to block {data.scannedTo}. Newer events could not be read right now; see {explorerLink}.
        </p>
      )}
      {entries && entries.length === 0 && data?.complete && <p className="mt-5 text-sm text-dim">No transactions yet.</p>}
      {entries && entries.length > 0 && (
        <ol className="mt-5 grid gap-3">
          {entries.map((e, i) => (
            <li key={`${e.tx}-${i}`} className="grid gap-1 border-t border-crease pt-3 sm:grid-cols-[9.5rem_1fr_auto] sm:gap-4">
              <span className="font-mono text-[11px] text-dim">
                {new Date(e.time * 1000).toLocaleString("en-GB", { day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit", second: "2-digit" })}
              </span>
              <span className="text-sm text-paper/85">{e.says}</span>
              <a
                href={`${EXPLORER}/tx/${e.tx}`}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1 font-mono text-[11px] text-dim hover:text-peach"
              >
                {e.tx.slice(0, 10)}
                <ArrowUpRightIcon size={11} />
              </a>
            </li>
          ))}
        </ol>
      )}
    </section>
  );
}

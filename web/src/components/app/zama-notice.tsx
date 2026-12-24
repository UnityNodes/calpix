"use client";

import Link from "next/link";
import { LockSimpleOpenIcon, WarningIcon } from "@phosphor-icons/react";
import { useQuery } from "@tanstack/react-query";
import { RUN } from "@/lib/proof";
import type { Pulse } from "@/lib/zama-pulse";

const POLL_MS = 60_000;

async function readPulse(): Promise<Pulse> {
  const res = await fetch("/api/zama", { cache: "no-store" });
  if (!res.ok) throw new Error("zama pulse");
  return res.json();
}

export function ZamaNotice({ started }: { started: boolean }) {
  const pulse = useQuery({ queryKey: ["zama-pulse"], queryFn: readPulse, refetchInterval: POLL_MS });
  if (pulse.data?.state !== "delayed") return null;
  return (
    <section role="status" className="leaf border-peach/60 p-5 md:p-6">
      <h2 className="font-display flex items-center gap-2.5 text-base font-bold tracking-[0.06em] text-peach uppercase">
        <WarningIcon size={18} weight="bold" className="shrink-0" />
        Zama&apos;s testnet is behind
      </h2>
      <p className="mt-3 max-w-[68ch] text-sm text-paper/80">
        New encrypted values from every app on BSC testnet are reaching Zama&apos;s gateway late, so they cannot be decrypted yet.{" "}
        {started
          ? "Your transactions still go through, but a step that has to decrypt will stop. Keep this tab open and try the step again later."
          : "A loan started now would stop at the first decryption. Agreement #" + RUN.agreement + " ran through a margin call to liquidation, and its terms decrypt right now without a wallet."}
      </p>
      <div className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-3">
        <Link href={`/app/a/${RUN.agreement}`} className="cx-btn cx-btn-solid h-11">
          <LockSimpleOpenIcon size={15} weight="bold" />
          Decrypt agreement #{RUN.agreement}
        </Link>
        <p className="font-mono text-[11px] text-dim">Checked every minute. This notice goes away once new values arrive.</p>
      </div>
    </section>
  );
}

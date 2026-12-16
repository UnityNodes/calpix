"use client";

import { useState } from "react";
import { feedAbi } from "@/lib/abi";
import { ADDR } from "@/lib/config";
import { useRunner } from "@/lib/hooks";
import { Steps } from "./steps";

export function DemoPrice({ owner, current }: { owner?: string; current?: number }) {
  const { run, write, steps, error, busy, address } = useRunner();
  const [usd, setUsd] = useState("");
  if (!address || !owner || owner.toLowerCase() !== address.toLowerCase()) return null;
  return (
    <section className="leaf p-5">
      <h2 className="font-display text-sm font-bold tracking-[0.12em] uppercase">Demo price</h2>
      <p className="mt-2 text-xs text-dim">You own the demo feed. Move BNB/USD to trigger a call or a liquidation.</p>
      <div className="mt-3 flex gap-2">
        <input className="cx-input" inputMode="decimal" placeholder={current ? String(current) : "600"} value={usd} onChange={(e) => setUsd(e.target.value)} />
        <button
          type="button"
          className="cx-btn h-11 shrink-0 px-3 text-[13px]"
          disabled={busy || !(Number(usd) > 0)}
          onClick={() =>
            run(() =>
              write(`Set BNB to $${usd}`, { address: ADDR.demoFeed, abi: feedAbi, functionName: "set", args: [BigInt(Math.round(Number(usd) * 1e8))] }),
            )
          }
        >
          Set price
        </button>
      </div>
      <Steps steps={steps} error={error} />
    </section>
  );
}

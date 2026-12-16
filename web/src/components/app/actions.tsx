"use client";

import { useState } from "react";
import { parseUnits } from "viem";
import type { Agreement } from "@/lib/chain";
import { CHECK, publicClient } from "@/lib/chain";
import { ADDR } from "@/lib/config";
import { escrowAbi } from "@/lib/escrow-abi";
import { encrypt64, revealBit } from "@/lib/fhe";
import { useRunner } from "@/lib/hooks";
import { Steps } from "./steps";

const escrow = { address: ADDR.escrow, abi: escrowAbi } as const;

type Role = "Lender" | "Borrower" | "Auditor" | null;

export function roleIn(a: Agreement, me: string | undefined, now: number): Role {
  if (!me) return null;
  const m = me.toLowerCase();
  if (a.lender.toLowerCase() === m) return "Lender";
  if (a.borrower.toLowerCase() === m) return "Borrower";
  if (a.auditor.account.toLowerCase() === m && a.auditor.until > now) return "Auditor";
  return null;
}

function Amount({ label, unit, value, onChange }: { label: string; unit: string; value: string; onChange: (v: string) => void }) {
  return (
    <label className="grid gap-1">
      <span className="text-[11px] tracking-[0.14em] text-dim uppercase">{label}</span>
      <div className="flex">
        <input className="cx-input" inputMode="decimal" value={value} onChange={(e) => onChange(e.target.value)} />
        <span className="flex items-center border border-l-0 border-crease px-3 font-mono text-[12px] text-dim">{unit}</span>
      </div>
    </label>
  );
}

export function Actions({ a, now }: { a: Agreement; now: number }) {
  const { run, write, step, steps, error, busy, address } = useRunner();
  const role = roleIn(a, address, now);
  const [collateral, setCollateral] = useState("0.03");
  const [repay, setRepay] = useState("10");
  const [withdraw, setWithdraw] = useState("0.001");
  const s = a.status;
  const pending = a.pending.kind !== "None";
  const pendingLive = pending && a.pending.requestedAt + 3600 > now;

  const settle = async () => {
    const handle = await publicClient.readContract({ ...escrow, functionName: "pendingResult", args: [a.id] });
    const { result, proof } = await step("Zama decrypts the one public bit", () => revealBit(handle));
    await write(`Settle: result ${result ? "yes" : "no"}`, { ...escrow, functionName: "settle", args: [a.id, result, proof] });
  };

  const check = (kind: number, label: string) =>
    run(async () => {
      await write(label, { ...escrow, functionName: "requestCheck", args: [a.id, kind] });
      await settle();
    });

  const sealedCall = (label: string, fn: "postCollateral" | "repay" | "withdrawCollateral", value: bigint) =>
    run(async () => {
      if (!address) throw new Error("Connect a wallet first");
      const sealed = await step("Encrypt the amount in this browser", () => encrypt64(address, [value]));
      await write(label, { ...escrow, functionName: fn, args: [a.id, sealed.handles[0], sealed.proof] });
    });

  const plain = (label: string, fn: "accept" | "draw" | "cancel" | "acceptAuditor" | "removeAuditor") =>
    run(() => write(label, { ...escrow, functionName: fn, args: [a.id] }));

  if (!address) return <p className="text-sm text-dim">Connect a wallet to act on this agreement.</p>;
  if (!role) return <p className="text-sm text-dim">This wallet has no role here, so it sees only the public record.</p>;

  const toUnits = (v: string, decimals: number) => {
    try {
      return parseUnits(v || "0", decimals);
    } catch {
      return 0n;
    }
  };
  const blocks: React.ReactNode[] = [];
  const btn = "cx-btn h-10 px-3.5 text-[13px]";

  if (pending) {
    blocks.push(
      <div key="pending" className="grid gap-2">
        <p className="text-sm text-paper/80">
          A {a.pending.kind.toLowerCase()} check is waiting. {pendingLive ? "Anyone can settle it." : "It expired; request a new one."}
        </p>
        {pendingLive && (
          <button type="button" className={`${btn} cx-btn-solid`} disabled={busy} onClick={() => run(settle)}>
            Settle the check
          </button>
        )}
      </div>,
    );
  }

  if (role === "Borrower" && s === "Open" && !a.accepted) {
    blocks.push(
      <button key="accept" type="button" className={`${btn} cx-btn-solid`} disabled={busy} onClick={() => plain("Accept the terms", "accept")}>
        Accept the terms
      </button>,
    );
  }
  if (role === "Borrower" && a.accepted && a.auditor.proposed !== "0x0000000000000000000000000000000000000000") {
    blocks.push(
      <button key="aa" type="button" className={btn} disabled={busy} onClick={() => plain("Accept the auditor", "acceptAuditor")}>
        Accept the proposed auditor
      </button>,
    );
  }
  if (role === "Borrower" && a.accepted && ["Open", "Active", "MarginCall", "Liquidatable"].includes(s)) {
    blocks.push(
      <div key="post" className="grid gap-2">
        <Amount label={s === "Open" ? "Pledge collateral" : "Top up collateral"} unit="cWBNB" value={collateral} onChange={setCollateral} />
        <button
          type="button"
          className={`${btn} ${s === "MarginCall" ? "cx-btn-solid" : ""}`}
          disabled={busy || toUnits(collateral, 6) === 0n}
          onClick={() => sealedCall("Post collateral", "postCollateral", toUnits(collateral, 6))}
        >
          Post sealed amount
        </button>
      </div>,
    );
  }
  if (role === "Borrower" && s === "Open" && a.accepted && !pending) {
    blocks.push(
      <div key="draw" className="grid gap-1">
        <button type="button" className={`${btn} cx-btn-solid`} disabled={busy} onClick={() => plain("Draw the principal", "draw")}>
          Draw the principal
        </button>
        <p className="text-xs text-dim">Pays the principal only if collateral covers the opening ratio. Otherwise it pays zero.</p>
      </div>,
    );
  }
  if (role === "Borrower" && ["Active", "MarginCall", "Liquidatable"].includes(s)) {
    blocks.push(
      <div key="repay" className="grid gap-2">
        <Amount label="Repay" unit="cUSDC" value={repay} onChange={setRepay} />
        <button
          type="button"
          className={btn}
          disabled={busy || toUnits(repay, 6) === 0n}
          onClick={() => sealedCall("Repay", "repay", toUnits(repay, 6))}
        >
          Repay sealed amount
        </button>
      </div>,
    );
  }
  if (role === "Borrower" && ["Open", "Active"].includes(s) && !pending) {
    blocks.push(
      <div key="withdraw" className="grid gap-2">
        <Amount label="Withdraw collateral" unit="cWBNB" value={withdraw} onChange={setWithdraw} />
        <button
          type="button"
          className={btn}
          disabled={busy || toUnits(withdraw, 6) === 0n}
          onClick={() => sealedCall("Withdraw collateral", "withdrawCollateral", toUnits(withdraw, 6))}
        >
          Withdraw, keeping the opening ratio
        </button>
      </div>,
    );
  }
  if (role === "Borrower" && ["Open", "Active", "MarginCall", "Liquidatable"].includes(s) && !pending) {
    blocks.push(
      <button key="close" type="button" className={btn} disabled={busy} onClick={() => check(CHECK.Close, "Ask to close")}>
        Close and take collateral back
      </button>,
    );
  }
  if (["Active", "MarginCall"].includes(s) && !pending) {
    blocks.push(
      <div key="checks" className="grid gap-2 sm:grid-cols-2">
        <button type="button" className={`${btn} justify-center`} disabled={busy} onClick={() => check(CHECK.Call, "Check the call line")}>
          Check call line
        </button>
        <button
          type="button"
          className={`${btn} justify-center`}
          disabled={busy}
          onClick={() => check(CHECK.Liquidation, "Check the liquidation line")}
        >
          Check liquidation line
        </button>
      </div>,
    );
  }
  if (role === "Lender" && s === "Liquidatable" && !pending) {
    blocks.push(
      <button
        key="liq"
        type="button"
        className={`${btn} cx-btn-solid`}
        disabled={busy}
        onClick={() =>
          run(async () => {
            await write("Liquidate", { ...escrow, functionName: "liquidate", args: [a.id] });
            await settle();
          })
        }
      >
        Liquidate
      </button>,
    );
  }
  if (role === "Lender" && s === "Open") {
    blocks.push(
      <button key="cancel" type="button" className={btn} disabled={busy} onClick={() => plain("Cancel the agreement", "cancel")}>
        Cancel before the draw
      </button>,
    );
  }
  if ((role === "Lender" || role === "Borrower") && a.auditor.account !== "0x0000000000000000000000000000000000000000") {
    blocks.push(
      <button key="ra" type="button" className={btn} disabled={busy} onClick={() => plain("Remove the auditor", "removeAuditor")}>
        Remove the auditor
      </button>,
    );
  }

  return (
    <div>
      <p className="text-[11px] tracking-[0.18em] text-peach uppercase">You are the {role.toLowerCase()}</p>
      {role === "Lender" && s === "Open" && (
        <p className="mt-2 text-xs text-dim">The draw pays out from your cUSDC, so keep enough wrapped and the escrow allowed.</p>
      )}
      <div className="mt-4 grid gap-5">{blocks.length ? blocks : <p className="text-sm text-dim">Nothing to do at this stage.</p>}</div>
      <Steps steps={steps} error={error} />
    </div>
  );
}

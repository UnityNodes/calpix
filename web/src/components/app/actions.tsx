"use client";

import { useState } from "react";
import { useReadContract, useWalletClient } from "wagmi";
import { parseUnits, zeroAddress } from "viem";
import type { Agreement } from "@/lib/chain";
import { CHECK, publicClient } from "@/lib/chain";
import { ADDR } from "@/lib/config";
import { escrowAbi } from "@/lib/escrow-abi";
import { encrypt64, revealBit, unseal } from "@/lib/fhe";
import { day, short } from "@/lib/format";
import { useRunner } from "@/lib/hooks";
import { Steps } from "./steps";

const escrow = { address: ADDR.escrow, abi: escrowAbi } as const;

type Role = "Lender" | "Borrower" | "Auditor" | null;

function roleIn(
  a: Agreement,
  me: string | undefined,
  now: number,
): Role {
  if (!me) return null;
  const m = me.toLowerCase();
  if (a.lender.toLowerCase() === m) return "Lender";
  if (a.borrower.toLowerCase() === m) return "Borrower";
  if (a.auditor.account.toLowerCase() === m && a.auditor.until > now)
    return "Auditor";
  return null;
}

function Amount({
  label,
  unit,
  value,
  onChange,
}: {
  label: string;
  unit: string;
  value: string;
  onChange: (v: string) => void;
}) {
  return (
    <label className="grid gap-1">
      <span className="text-[11px] tracking-[0.14em] text-dim uppercase">
        {label}
      </span>
      <div className="flex">
        <input
          className="cx-input"
          inputMode="decimal"
          value={value}
          onChange={(e) => onChange(e.target.value)}
        />
        <span className="flex items-center border border-l-0 border-crease px-3 font-mono text-[12px] text-dim">
          {unit}
        </span>
      </div>
    </label>
  );
}

function ChecksLeft({
  id,
  who,
  now,
}: {
  id: bigint;
  who: `0x${string}`;
  now: number;
}) {
  const { data } = useReadContract({
    ...escrow,
    functionName: "checksLeft",
    args: [id, who],
    query: { refetchInterval: 15_000 },
  });
  const { data: perHour } = useReadContract({
    ...escrow,
    functionName: "CHECKS_PER_HOUR",
  });
  if (!data || perHour === undefined) return null;
  const [left, resetsAt] = data;
  const minutes =
    resetsAt > 0n ? Math.max(1, Math.ceil((Number(resetsAt) - now) / 60)) : 0;
  return (
    <p className="text-xs text-dim sm:col-span-2">
      {left.toString()} of {perHour.toString()} checks left this hour
      {left === 0n && minutes > 0 ? `, more in ${minutes} min` : ""}. The limit
      stops anyone from narrowing the hidden numbers by checking over and over.
    </p>
  );
}

type Side = "lender" | "borrower";

function sideOf(a: Agreement, role: ReturnType<typeof roleIn>): Side {
  if (role === "Lender") return "lender";
  if (role === "Borrower") return "borrower";
  return a.checks.borrower.requestedAt > a.checks.lender.requestedAt
    ? "borrower"
    : "lender";
}

export function Actions({ a, now }: { a: Agreement; now: number }) {
  const { run, write, step, steps, error, busy, address } = useRunner();
  const role = roleIn(a, address, now);
  const [collateral, setCollateral] = useState("0.03");
  const [repay, setRepay] = useState("10.1");
  const [withdraw, setWithdraw] = useState("0.001");
  const { data: wallet } = useWalletClient();
  const [privateBit, setPrivateBit] = useState<{
    at: number;
    short: boolean;
  } | null>(null);
  const s = a.status;
  const side = sideOf(a, role);
  const own = a.checks[side];
  const sealedLive =
    own.kind !== "None" && own.publishedAt === 0 && own.requestedAt + 900 > now;
  const publicSides = (["lender", "borrower"] as const).filter(
    (who) => a.checks[who].kind !== "None" && a.checks[who].publishedAt > 0,
  );
  const isLive = (at: number) => at > 0 && at + 3600 > now;
  const seizingLive = isLive(a.seizingAt);
  const myBit =
    privateBit && privateBit.at === own.requestedAt
      ? privateBit.short
      : null;
  const actionable =
    myBit === null
      ? false
      : own.kind === "Liquidation"
        ? myBit
        : s === "Active"
          ? myBit
          : s === "Liquidatable"
            ? !myBit
            : s === "MarginCall" && (!myBit || now >= a.cureDeadline);
  const closingLive = a.closingAt > 0 && a.closingAt + 3600 > now;

  const settle = async (who: Side) => {
    const handle = await publicClient.readContract({
      ...escrow,
      functionName: "pendingResult",
      args: [a.id, a[who]],
    });
    const { result, proof } = await step(
      "Zama decrypts the one public bit",
      () => revealBit(handle),
    );
    await write(`Settle: result ${result ? "yes" : "no"}`, {
      ...escrow,
      functionName: "settle",
      args: [a.id, a[who], result, proof],
    });
  };

  const settleSeize = async () => {
    const [, handle] = await publicClient.readContract({
      ...escrow,
      functionName: "seizingOf",
      args: [a.id],
    });
    const { result, proof } = await step(
      "Zama decrypts whether the loan is still short",
      () => revealBit(handle),
    );
    await write(`Settle the seizure: ${result ? "short" : "covered"}`, {
      ...escrow,
      functionName: "settleSeize",
      args: [a.id, result, proof],
    });
  };

  const settleClose = async () => {
    const [, handle] = await publicClient.readContract({
      ...escrow,
      functionName: "closingOf",
      args: [a.id],
    });
    const { result, proof } = await step(
      "Zama decrypts whether the debt is zero",
      () => revealBit(handle),
    );
    await write(`Settle the close: ${result ? "repaid" : "debt outstanding"}`, {
      ...escrow,
      functionName: "settleClose",
      args: [a.id, result, proof],
    });
  };

  const readPrivately = async () => {
    if (!wallet) throw new Error("Connect a wallet first");
    const [handle, p] = await Promise.all([
      publicClient.readContract({
        ...escrow,
        functionName: "pendingResult",
        args: [a.id, a[side]],
      }),
      publicClient.readContract({
        ...escrow,
        functionName: "pendingOf",
        args: [a.id, a[side]],
      }),
    ]);
    const out = await step("Read the sealed answer in this browser", () =>
      unseal(wallet, [{ handle, contract: ADDR.escrow }]),
    );
    setPrivateBit({ at: Number(p[1]), short: out[handle] !== 0n });
  };

  const check = (kind: number, label: string) =>
    run(async () => {
      await write(label, {
        ...escrow,
        functionName: "requestCheck",
        args: [a.id, kind],
      });
      if (kind === CHECK.Close) await settleClose();
      else await readPrivately();
    });

  const publishAndSettle = () =>
    run(async () => {
      await write("Publish the one bit", {
        ...escrow,
        functionName: "publish",
        args: [a.id],
      });
      await settle(side);
    });

  const sealedCall = (
    label: string,
    fn: "postCollateral" | "repay" | "withdrawCollateral",
    value: bigint,
  ) =>
    run(async () => {
      if (!address) throw new Error("Connect a wallet first");
      const sealed = await step("Encrypt the amount in this browser", () =>
        encrypt64(address, [value]),
      );
      await write(label, {
        ...escrow,
        functionName: fn,
        args: [a.id, sealed.handles[0], sealed.proof],
      });
    });

  const plain = (label: string, fn: "draw" | "cancel" | "removeAuditor") =>
    run(() => write(label, { ...escrow, functionName: fn, args: [a.id] }));

  const acceptAuditor = () =>
    run(() =>
      write("Accept this auditor", {
        ...escrow,
        functionName: "acceptAuditor",
        args: [a.id, a.auditor.proposed, BigInt(a.auditor.proposedUntil)],
      }),
    );

  const accept = () =>
    run(() =>
      write("Accept exactly these terms", {
        ...escrow,
        functionName: "accept",
        args: [a.id, a.termsHash],
      }),
    );

  if (!address)
    return (
      <p className="text-sm text-dim">
        Connect a wallet to act on this agreement.
      </p>
    );
  if (!role)
    return (
      <p className="text-sm text-dim">
        This wallet has no role here, so it sees only the public record.
      </p>
    );

  const toUnits = (v: string, decimals: number) => {
    try {
      return parseUnits(v || "0", decimals);
    } catch {
      return 0n;
    }
  };
  const blocks: React.ReactNode[] = [];
  const btn = "cx-btn h-10 px-3.5 text-[13px]";

  if (sealedLive) {
    const line =
      own.kind === "Liquidation" ? "liquidation line" : "call line";
    const capNote =
      own.kind === "Call" ? ", or over the cap on total borrowing" : "";
    blocks.push(
      <div key="sealed" className="grid gap-2 border border-crease p-3">
        <p className="text-sm text-paper/80">
          A sealed {own.kind.toLowerCase()} check is waiting. Only the
          parties and their auditor can read its answer; the chain has learned nothing.
        </p>
        {myBit === null ? (
          <button
            type="button"
            className={btn}
            disabled={busy}
            onClick={() => run(readPrivately)}
          >
            Read the answer privately
          </button>
        ) : (
          <>
            <p
              className={`font-mono text-[13px] ${myBit ? "text-coral" : "text-tide"}`}
            >
              {myBit ? `below the ${line}${capNote}` : `covered at the ${line}`}
            </p>
            <p className="text-xs text-dim">
              {actionable
                ? "Publishing this one bit lets the contract change the status."
                : "Nothing to act on. Leave it sealed; it expires on its own in 15 minutes."}
            </p>
            {(role === "Lender" || role === "Borrower") && (
              <button
                type="button"
                className={`${btn} ${actionable ? "cx-btn-solid" : ""}`}
                disabled={busy}
                onClick={publishAndSettle}
              >
                {actionable ? "Publish and act" : "Publish anyway"}
              </button>
            )}
          </>
        )}
      </div>,
    );
  }
  for (const who of publicSides) {
    const live = isLive(a.checks[who].requestedAt);
    blocks.push(
      <div key={`public-${who}`} className="grid gap-2">
        <p className="text-sm text-paper/80">
          The {who}&apos;s {a.checks[who].kind.toLowerCase()} result is public.{" "}
          {live
            ? "Anyone can settle it."
            : "It expired; request a new check."}
        </p>
        {live && !seizingLive && (
          <button
            type="button"
            className={`${btn} cx-btn-solid`}
            disabled={busy}
            onClick={() => run(() => settle(who))}
          >
            Settle the check
          </button>
        )}
      </div>,
    );
  }
  if (seizingLive) {
    blocks.push(
      <div key="seizing" className="grid gap-2">
        <p className="text-sm text-paper/80">
          The lender started a seizure. Its public bit says whether the loan is
          still short; anyone can settle it.
        </p>
        <button
          type="button"
          className={`${btn} cx-btn-solid`}
          disabled={busy}
          onClick={() => run(settleSeize)}
        >
          Settle the seizure
        </button>
      </div>,
    );
  }

  if (role === "Borrower" && s === "Open" && !a.accepted) {
    if (a.auditor.proposed !== zeroAddress)
      blocks.push(
        <p key="accept-auditor" className="text-xs text-peach">
          Accepting also gives the auditor {short(a.auditor.proposed)} read access to this agreement until{" "}
          {day(a.auditor.proposedUntil)}.
        </p>,
      );
    blocks.push(
      <p key="accept-note" className="text-xs text-dim">
        Decrypt the terms on the left before you accept. If the lender set a cap
        on your total borrowing, any loan that takes you above it puts this one
        into a margin call, and more collateral does not fix that: only repaying
        does.
      </p>,
      <button
        key="accept"
        type="button"
        className={`${btn} cx-btn-solid`}
        disabled={busy}
        onClick={accept}
      >
        Accept the terms
      </button>,
    );
  }
  if (
    role === "Borrower" &&
    a.accepted &&
    a.auditor.proposed !== "0x0000000000000000000000000000000000000000"
  ) {
    blocks.push(
      <button
        key="aa"
        type="button"
        className={btn}
        disabled={busy}
        onClick={acceptAuditor}
      >
        Accept the proposed auditor
      </button>,
    );
  }
  if (
    role === "Borrower" &&
    a.accepted &&
    ["Open", "Active", "MarginCall", "Liquidatable"].includes(s)
  ) {
    blocks.push(
      <div key="post" className="grid gap-2">
        <Amount
          label={s === "Open" ? "Pledge collateral" : "Top up collateral"}
          unit="cWBNB"
          value={collateral}
          onChange={setCollateral}
        />
        <button
          type="button"
          className={`${btn} ${s === "MarginCall" ? "cx-btn-solid" : ""}`}
          disabled={busy || toUnits(collateral, 6) === 0n}
          onClick={() =>
            sealedCall(
              "Post collateral",
              "postCollateral",
              toUnits(collateral, 6),
            )
          }
        >
          Post sealed amount
        </button>
      </div>,
    );
  }
  if (role === "Borrower" && s === "Open" && a.accepted) {
    blocks.push(
      <div key="draw" className="grid gap-1">
        <button
          type="button"
          className={`${btn} cx-btn-solid`}
          disabled={busy}
          onClick={() => plain("Draw the principal", "draw")}
        >
          Draw the principal
        </button>
        <p className="text-xs text-dim">
          Pays the principal only if collateral covers the opening ratio.
          Otherwise it pays zero.
        </p>
      </div>,
    );
  }
  if (
    role === "Borrower" &&
    ["Active", "MarginCall", "Liquidatable"].includes(s)
  ) {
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
  if (role === "Borrower" && ["Open", "Active"].includes(s) && a.accepted) {
    blocks.push(
      <div key="withdraw" className="grid gap-2">
        <Amount
          label="Withdraw collateral"
          unit="cWBNB"
          value={withdraw}
          onChange={setWithdraw}
        />
        <button
          type="button"
          className={btn}
          disabled={busy || toUnits(withdraw, 6) === 0n}
          onClick={() =>
            sealedCall(
              "Withdraw collateral",
              "withdrawCollateral",
              toUnits(withdraw, 6),
            )
          }
        >
          Withdraw, keeping the opening ratio
        </button>
      </div>,
    );
  }
  if (closingLive) {
    blocks.push(
      <button
        key="closing"
        type="button"
        className={`${btn} cx-btn-solid`}
        disabled={busy}
        onClick={() => run(settleClose)}
      >
        Settle the close request
      </button>,
    );
  }
  if (
    role === "Borrower" &&
    a.accepted &&
    ["Open", "Active", "MarginCall", "Liquidatable"].includes(s)
  ) {
    blocks.push(
      <button
        key="close"
        type="button"
        className={btn}
        disabled={busy}
        onClick={() => check(CHECK.Close, "Ask to close")}
      >
        Close and take collateral back
      </button>,
    );
  }
  const canCheck = role === "Lender" || role === "Borrower";
  if (canCheck && s === "Liquidatable" && !seizingLive) {
    blocks.push(
      <div key="recheck" className="grid gap-1">
        <button
          type="button"
          className={`${btn} justify-center`}
          disabled={busy}
          onClick={() => check(CHECK.Call, "Check the call line")}
        >
          Check call line
        </button>
        <p className="text-xs text-dim">
          If the loan is covered again, publishing the answer returns it to
          active.
        </p>
      </div>,
    );
  }
  if (canCheck && ["Active", "MarginCall"].includes(s) && !seizingLive) {
    blocks.push(
      <div key="checks" className="grid gap-2 sm:grid-cols-2">
        <button
          type="button"
          className={`${btn} justify-center`}
          disabled={busy}
          onClick={() => check(CHECK.Call, "Check the call line")}
        >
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
        {address && <ChecksLeft id={a.id} who={address} now={now} />}
      </div>,
    );
  }
  if (
    role === "Lender" &&
    s === "Liquidatable" &&
    !seizingLive &&
    now < a.liquidateFrom
  ) {
    blocks.push(
      <p key="cooldown" className="text-sm text-paper/80">
        The last seizure got no answer from Zama in time. The borrower has{" "}
        {Math.ceil((a.liquidateFrom - now) / 60)} min to act before you can try again.
      </p>,
    );
  }
  if (
    role === "Lender" &&
    s === "Liquidatable" &&
    !seizingLive &&
    now >= a.liquidateFrom
  ) {
    blocks.push(
      <button
        key="liq"
        type="button"
        className={`${btn} cx-btn-solid`}
        disabled={busy}
        onClick={() =>
          run(async () => {
            await write("Liquidate", {
              ...escrow,
              functionName: "liquidate",
              args: [a.id],
            });
            await settleSeize();
          })
        }
      >
        Liquidate
      </button>,
    );
  }
  if (role === "Lender" && s === "Open") {
    blocks.push(
      <button
        key="cancel"
        type="button"
        className={btn}
        disabled={busy}
        onClick={() => plain("Cancel the agreement", "cancel")}
      >
        Cancel before the draw
      </button>,
    );
  }
  if (
    (role === "Lender" || role === "Borrower") &&
    a.auditor.account !== "0x0000000000000000000000000000000000000000"
  ) {
    blocks.push(
      <button
        key="ra"
        type="button"
        className={btn}
        disabled={busy}
        onClick={() => plain("Remove the auditor", "removeAuditor")}
      >
        Remove the auditor
      </button>,
    );
  }

  return (
    <div>
      <p className="text-[11px] tracking-[0.18em] text-peach uppercase">
        You are the {role.toLowerCase()}
      </p>
      {role === "Lender" && s === "Open" && (
        <p className="mt-2 text-xs text-dim">
          The draw pays out from your cUSDC, so keep enough wrapped and the
          escrow allowed.
        </p>
      )}
      <div className="mt-4 grid gap-5">
        {blocks.length ? (
          blocks
        ) : (
          <p className="text-sm text-dim">Nothing to do at this stage.</p>
        )}
      </div>
      <Steps steps={steps} error={error} />
    </div>
  );
}

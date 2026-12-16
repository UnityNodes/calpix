"use client";

import { useQuery } from "@tanstack/react-query";
import { formatEther, parseEther, parseUnits } from "viem";
import { ctokenAbi, erc20Abi } from "@/lib/abi";
import { publicClient } from "@/lib/chain";
import { ADDR } from "@/lib/config";
import { unseal } from "@/lib/fhe";
import { bnbFromUnits, units } from "@/lib/format";
import { useRunner } from "@/lib/hooks";
import { useState } from "react";
import { Steps } from "./steps";

const MAX_UINT48 = 2n ** 48n - 1n;

export function WalletPrep() {
  const { run, write, step, steps, error, busy, wallet, address } = useRunner();
  const [balances, setBalances] = useState<{ cwbnb: bigint; cusdc: bigint } | null>(null);

  const state = useQuery({
    queryKey: ["prep", address],
    enabled: Boolean(address),
    refetchInterval: 15_000,
    queryFn: async () => {
      const a = address!;
      const [bnb, opC, opD] = await Promise.all([
        publicClient.getBalance({ address: a }),
        publicClient.readContract({ address: ADDR.cwbnb, abi: ctokenAbi, functionName: "isOperator", args: [a, ADDR.escrow] }),
        publicClient.readContract({ address: ADDR.cusdc, abi: ctokenAbi, functionName: "isOperator", args: [a, ADDR.escrow] }),
      ]);
      return { bnb, operator: opC && opD };
    },
  });

  if (!address) return null;

  const wrapBnb = () =>
    run(async () => {
      const amount = parseEther("0.05");
      await write("Deposit 0.05 tBNB as WBNB", { address: ADDR.wbnb, abi: erc20Abi, functionName: "deposit", value: amount });
      await write("Approve the cWBNB wrapper", { address: ADDR.wbnb, abi: erc20Abi, functionName: "approve", args: [ADDR.cwbnb, amount] });
      await write("Wrap into confidential cWBNB", { address: ADDR.cwbnb, abi: ctokenAbi, functionName: "wrap", args: [address, amount] });
    });

  const mintUsdc = () =>
    run(async () => {
      const amount = parseUnits("20", 6);
      await write("Mint 20 test USDC", { address: ADDR.usdc, abi: erc20Abi, functionName: "mint", args: [address, amount] });
      await write("Approve the cUSDC wrapper", { address: ADDR.usdc, abi: erc20Abi, functionName: "approve", args: [ADDR.cusdc, amount] });
      await write("Wrap into confidential cUSDC", { address: ADDR.cusdc, abi: ctokenAbi, functionName: "wrap", args: [address, amount] });
    });

  const allow = () =>
    run(async () => {
      await write("Let the escrow move your cWBNB", { address: ADDR.cwbnb, abi: ctokenAbi, functionName: "setOperator", args: [ADDR.escrow, MAX_UINT48] });
      await write("Let the escrow move your cUSDC", { address: ADDR.cusdc, abi: ctokenAbi, functionName: "setOperator", args: [ADDR.escrow, MAX_UINT48] });
    });

  const read = () =>
    run(async () => {
      if (!wallet) throw new Error("Connect a wallet first");
      const [hc, hd] = await Promise.all([
        publicClient.readContract({ address: ADDR.cwbnb, abi: ctokenAbi, functionName: "confidentialBalanceOf", args: [address] }),
        publicClient.readContract({ address: ADDR.cusdc, abi: ctokenAbi, functionName: "confidentialBalanceOf", args: [address] }),
      ]);
      const out = await step("Sign to read your confidential balances", () =>
        unseal(wallet, [
          { handle: hc, contract: ADDR.cwbnb },
          { handle: hd, contract: ADDR.cusdc },
        ]),
      );
      setBalances({ cwbnb: out[hc], cusdc: out[hd] });
    });

  return (
    <section className="leaf p-5 md:p-6">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 className="font-display text-sm font-bold tracking-[0.12em] uppercase">Test wallet</h2>
        <span className="font-mono text-[12px] text-dim">
          {state.data ? `${Number(formatEther(state.data.bnb)).toFixed(4)} tBNB` : "…"}
        </span>
      </div>
      <dl className="mt-4 grid grid-cols-2 gap-3 font-mono text-[13px]">
        <div>
          <dt className="text-[11px] tracking-[0.14em] text-dim uppercase">cWBNB</dt>
          <dd className="mt-1">{balances ? bnbFromUnits(balances.cwbnb) : <span className="sealed">sealed</span>}</dd>
        </div>
        <div>
          <dt className="text-[11px] tracking-[0.14em] text-dim uppercase">cUSDC</dt>
          <dd className="mt-1">{balances ? units(balances.cusdc) : <span className="sealed">sealed</span>}</dd>
        </div>
      </dl>
      <div className="mt-5 flex flex-wrap gap-2">
        <button type="button" className="cx-btn h-9 px-3 text-[13px]" disabled={busy} onClick={read}>
          Read balances
        </button>
        <button type="button" className="cx-btn h-9 px-3 text-[13px]" disabled={busy} onClick={wrapBnb}>
          Wrap 0.05 tBNB
        </button>
        <button type="button" className="cx-btn h-9 px-3 text-[13px]" disabled={busy} onClick={mintUsdc}>
          Get 20 cUSDC
        </button>
        {state.data && !state.data.operator && (
          <button type="button" className="cx-btn cx-btn-solid h-9 px-3 text-[13px]" disabled={busy} onClick={allow}>
            Allow the escrow
          </button>
        )}
      </div>
      <p className="mt-3 text-xs text-dim">
        Borrowers need cWBNB, lenders need cUSDC. Both sides allow the escrow to move their confidential tokens once.
      </p>
      <Steps steps={steps} error={error} />
    </section>
  );
}

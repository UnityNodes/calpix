"use client";

import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useCallback, useState } from "react";
import type { Abi, Address } from "viem";
import { useAccount, useWalletClient } from "wagmi";
import { bscTestnet } from "viem/chains";
import { publicClient, readAgreement, readAll } from "./chain";
import { explain } from "./tx";

export function useAgreements() {
  return useQuery({ queryKey: ["agreements"], queryFn: readAll, refetchInterval: 15_000 });
}

export function useAgreement(id: bigint) {
  return useQuery({ queryKey: ["agreement", id.toString()], queryFn: () => readAgreement(id), refetchInterval: 8_000 });
}

export type Step = { label: string; hash?: `0x${string}`; state: "running" | "done" | "failed" };

export function useRunner() {
  const { data: wallet } = useWalletClient();
  const { address } = useAccount();
  const qc = useQueryClient();
  const [steps, setSteps] = useState<Step[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const mark = (label: string, patch: Partial<Step>) =>
    setSteps((prev) => prev.map((s) => (s.label === label && s.state === "running" ? { ...s, ...patch } : s)));

  const step = useCallback(async <T,>(label: string, work: () => Promise<T>) => {
    setSteps((prev) => [...prev, { label, state: "running" }]);
    try {
      const out = await work();
      mark(label, { state: "done" });
      return out;
    } catch (e) {
      mark(label, { state: "failed" });
      throw e;
    }
  }, []);

  const write = useCallback(
    async (label: string, call: { address: Address; abi: Abi; functionName: string; args?: readonly unknown[]; value?: bigint }) => {
      if (!wallet || !address) throw new Error("Connect a wallet first");
      setSteps((prev) => [...prev, { label, state: "running" }]);
      try {
        await publicClient.simulateContract({ ...call, account: address } as never);
        const hash = await wallet.writeContract({ ...call, account: address, chain: bscTestnet } as never);
        mark(label, { hash });
        let replaced = false;
        const receipt = await publicClient.waitForTransactionReceipt({
          hash,
          pollingInterval: 1500,
          retryCount: 40,
          onReplaced: ({ reason }) => {
            replaced = reason !== "repriced";
          },
        });
        if (replaced) throw new Error(`${label} was cancelled in the wallet`);
        if (receipt.status !== "success") throw new Error(`${label} reverted`);
        mark(label, { state: "done", hash });
        return receipt;
      } catch (e) {
        mark(label, { state: "failed" });
        throw e;
      }
    },
    [wallet, address],
  );

  const run = useCallback(
    async (job: () => Promise<unknown>) => {
      setBusy(true);
      setError(null);
      setSteps([]);
      try {
        await job();
      } catch (e) {
        setError(explain(e));
      } finally {
        setBusy(false);
        qc.invalidateQueries();
      }
    },
    [qc],
  );

  return { run, write, step, steps, error, busy, wallet, address };
}

"use client";

import { type Abi, type Address, type Hex, type WalletClient } from "viem";
import { bscTestnet } from "viem/chains";
import { CHECK, publicClient, readAgreement, readPending, type Status } from "./chain";
import { ADDR } from "./config";
import { escrowAbi } from "./escrow-abi";
import { encrypt64With, localWallet, revealBit, unseal } from "./fhe";
import { whileNodesBusy } from "./rpc";

export type Item = { key: string; label: string; state: "todo" | "running" | "done" | "failed"; hash?: string; said?: string };
export type Facts = {
  keys: { lender: Hex; borrower: Hex; second?: Hex } | null;
  id: number | null;
  otherId: number | null;
  feed: Address | null;
  pool: { lender: Address; borrower: Address } | null;
  cureDeadline: number | null;
  totalOwed: number | null;
  seen: Record<string, Hex>;
};
export type Run<A extends string, S extends string> = Facts & {
  stage: S | null;
  done: string[];
  steps: Partial<Record<A, Item[]>>;
  error: string | null;
};
export type Flow<A extends string, S extends string> = Record<A, { from: Array<S | null>; to: S }>;
export type Out = { hash?: string; said?: string; patch?: Partial<Facts> };
export type Sub = { key: string; label: string; work: (run: Facts) => Promise<Out> };
export type Role = "lender" | "borrower";
type Call = { address: Address; abi: Abi; functionName: string; args?: readonly unknown[]; value?: bigint };

export const NO_FACTS: Facts = { keys: null, id: null, otherId: null, feed: null, pool: null, cureDeadline: null, totalOwed: null, seen: {} };

const GAS_PRICE = 100_000_000n;
const TRANSFER_GAS = 21_000n;
const RECEIPT_POLL_MS = 1000;
const RECEIPT_TIMEOUT_MS = 120_000;
const STATUS_WAIT_MS = 15_000;
const SEAL_SECONDS = 840;
export const REQUEST_SECONDS = 3600;
export const OPERATOR_UNTIL = 2 ** 48 - 1;
export const AUDITOR_SECONDS = 7 * 86400;
export const PRICE_DECIMALS = 10n ** 8n;
export const WBNB_PER_UNIT = 10n ** 12n;
export const escrow = { address: ADDR.escrow, abi: escrowAbi as Abi } as const;
const nonces = new Map<string, number>();
const BUSY_TRIES = 8;
const BUSY_PAUSE_MS = 2_500;
export const seconds = (since: number) => ((Date.now() - since) / 1000).toFixed(1);
export const now = () => Math.floor(Date.now() / 1000);

export function walletsOf(run: Pick<Facts, "keys">) {
  if (!run.keys) throw new Error("This tab has no demo wallets yet.");
  return { lender: localWallet(run.keys.lender), borrower: localWallet(run.keys.borrower) };
}

const lanes = new Map<string, Promise<unknown>>();

function inTurn<T>(address: Address, work: () => Promise<T>): Promise<T> {
  const run = (lanes.get(address) ?? Promise.resolve()).then(work, work);
  lanes.set(
    address,
    run.catch(() => {}),
  );
  return run;
}

export async function both<A, B>(a: Promise<A>, b: Promise<B>): Promise<[A, B]> {
  const [x, y] = await Promise.allSettled([a, b]);
  if (x.status === "rejected") throw x.reason;
  if (y.status === "rejected") throw y.reason;
  return [x.value, y.value];
}

export function send(wallet: WalletClient, call: Call) {
  const account = wallet.account!;
  return inTurn(account.address, async () => {
    const known = nonces.get(account.address);
    const nonce = known ?? (await publicClient.getTransactionCount({ address: account.address, blockTag: "pending" }));
    try {
      const hash = await whileNodesBusy(() => wallet.writeContract({ ...call, account, chain: bscTestnet, gasPrice: GAS_PRICE, nonce } as never), BUSY_TRIES, BUSY_PAUSE_MS);
      nonces.set(account.address, nonce + 1);
      const receipt = await publicClient.waitForTransactionReceipt({ hash, pollingInterval: RECEIPT_POLL_MS, timeout: RECEIPT_TIMEOUT_MS });
      if (receipt.status !== "success") throw new Error(`${call.functionName} reverted`);
      return receipt;
    } catch (e) {
      nonces.delete(account.address);
      throw e;
    }
  });
}

export const hashOf = async (wallet: WalletClient, call: Call) => (await send(wallet, call)).transactionHash;

export const statusOf = async (id: number) => (await readAgreement(BigInt(id))).status;

export async function expectStatus(id: number, want: Status) {
  const until = Date.now() + STATUS_WAIT_MS;
  let got = await statusOf(id);
  while (got !== want && Date.now() < until) {
    await new Promise((r) => setTimeout(r, RECEIPT_POLL_MS));
    got = await statusOf(id);
  }
  if (got !== want) throw new Error(`The escrow says ${got}, expected ${want}.`);
}

export const isAccepted = (id: number) => publicClient.readContract({ ...escrow, functionName: "isAccepted", args: [BigInt(id)] });

async function publishOnce(wallet: WalletClient, id: number) {
  const check = await readPending(BigInt(id), wallet.account!.address);
  if (check.publishedAt > 0) return {};
  const expired = check.kind === "None" || check.requestedAt + SEAL_SECONDS <= now();
  if (expired) await hashOf(wallet, { ...escrow, functionName: "requestCheck", args: [BigInt(id), CHECK.Call] });
  return { hash: await hashOf(wallet, { ...escrow, functionName: "publish", args: [BigInt(id)] }) };
}

export async function sealedCall(wallet: WalletClient, values: bigint[], call: (handles: Hex[], proof: Hex) => Call, contract?: Address) {
  const sealed = await encrypt64With(wallet, values, contract);
  return hashOf(wallet, call(sealed.handles, sealed.proof));
}

async function renewIfExpired(wallet: WalletClient, id: number) {
  const check = await readPending(BigInt(id), wallet.account!.address);
  if (check.requestedAt + REQUEST_SECONDS > now()) return;
  await hashOf(wallet, { ...escrow, functionName: "requestCheck", args: [BigInt(id), CHECK.Call] });
  await hashOf(wallet, { ...escrow, functionName: "publish", args: [BigInt(id)] });
}

async function readBit(wallet: WalletClient, id: number) {
  const handle = (await publicClient.readContract({ ...escrow, functionName: "pendingResult", args: [BigInt(id), wallet.account!.address] })) as Hex;
  const t0 = Date.now();
  const out = await unseal(wallet, [{ handle, contract: ADDR.escrow }]);
  return { short: out[handle] !== 0n, took: seconds(t0) };
}

async function settleBit(wallet: WalletClient, id: number) {
  const handle = (await publicClient.readContract({ ...escrow, functionName: "pendingResult", args: [BigInt(id), wallet.account!.address] })) as Hex;
  const t0 = Date.now();
  const { result, proof } = await revealBit(handle, wallet);
  const took = seconds(t0);
  return { bit: result, took, hash: await hashOf(wallet, { ...escrow, functionName: "settle", args: [BigInt(id), wallet.account!.address, result, proof] }) };
}

export async function settleSeizure(wallet: WalletClient, id: number) {
  const [, handle] = (await publicClient.readContract({ ...escrow, functionName: "seizingOf", args: [BigInt(id)] })) as [bigint, Hex];
  const t0 = Date.now();
  const { result, proof } = await revealBit(handle, wallet);
  const took = seconds(t0);
  return { took, hash: await hashOf(wallet, { ...escrow, functionName: "settleSeize", args: [BigInt(id), result, proof] }) };
}

async function pay(wallet: WalletClient, to: Address, value: bigint) {
  const account = wallet.account!;
  nonces.delete(account.address);
  const hash = await wallet.sendTransaction({ account, chain: bscTestnet, to, value, gas: TRANSFER_GAS, gasPrice: GAS_PRICE });
  await publicClient.waitForTransactionReceipt({ hash, pollingInterval: RECEIPT_POLL_MS, timeout: RECEIPT_TIMEOUT_MS });
  return hash;
}

export async function shareGas(wallet: WalletClient, to: Address, value: bigint) {
  if ((await publicClient.getBalance({ address: to })) > 0n) return undefined;
  return inTurn(wallet.account!.address, () => pay(wallet, to, value));
}

function sweep(wallet: WalletClient, to: Address) {
  const { address } = wallet.account!;
  return inTurn(address, async () => {
    const spare = (await publicClient.getBalance({ address })) - TRANSFER_GAS * GAS_PRICE;
    if (spare > 0n) await pay(wallet, to, spare);
  });
}

export const request = (who: "lender" | "borrower", label: string, said?: string): Sub => ({
  key: "request",
  label,
  work: async (run) => ({ hash: await hashOf(walletsOf(run)[who], { ...escrow, functionName: "requestCheck", args: [BigInt(run.id!), CHECK.Call] }), said }),
});

export const read = (who: "lender" | "borrower", expectShort: boolean, said: (took: string) => string): Sub => ({
  key: "read",
  label: `This browser signs as the ${who} and decrypts the answer`,
  work: async (run) => {
    const { short: isShort, took } = await readBit(walletsOf(run)[who], run.id!);
    if (isShort !== expectShort) throw new Error(`The sealed answer was ${isShort ? "short" : "covered"}, the demo expected the opposite.`);
    return { said: said(took) };
  },
});

export const publish = (who: "lender" | "borrower"): Sub => ({
  key: "publish",
  label: `The ${who} publishes the answer`,
  work: async (run) => ({
    ...(await publishOnce(walletsOf(run)[who], run.id!)),
    said: "From this transaction on, anyone may ask Zama's KMS to decrypt this one bit. Nothing else becomes public.",
  }),
});

export const settle = (who: "lender" | "borrower", label: string, want: Status, said: (bit: boolean, took: string) => string, patch: (id: number) => Promise<Partial<Facts>>): Sub => ({
  key: "settle",
  label,
  work: async (run) => {
    if ((await statusOf(run.id!)) === want) return { patch: await patch(run.id!) };
    await renewIfExpired(walletsOf(run)[who], run.id!);
    const { bit, took, hash } = await settleBit(walletsOf(run)[who], run.id!);
    await expectStatus(run.id!, want);
    return { hash, said: said(bit, took), patch: await patch(run.id!) };
  },
});

export const cureDeadline = async (id: number) => ({ cureDeadline: (await readAgreement(BigInt(id))).cureDeadline });
export const noDeadline = async () => ({ cureDeadline: null });

export const RETURN_GAS: Sub = {
  key: "return",
  label: "The wallets send their unspent test BNB back to the demo",
  work: async (run) => {
    const { lender, borrower } = walletsOf(run);
    await both(sweep(lender, run.pool!.lender), sweep(borrower, run.pool!.borrower));
    if (run.keys?.second) await sweep(localWallet(run.keys.second), run.pool!.lender);
    return {};
  },
};


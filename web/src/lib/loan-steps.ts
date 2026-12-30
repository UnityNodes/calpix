"use client";

import { parseEventLogs, type Address, type Hex, type WalletClient } from "viem";
import { generatePrivateKey, privateKeyToAddress } from "viem/accounts";
import { ctokenAbi, demoFeedsAbi, erc20Abi } from "./abi";
import { CHECK, publicClient, readDemoFeed } from "./chain";
import { ADDR } from "./config";
import { escrowAbi } from "./escrow-abi";
import { encrypt64With, revealBit } from "./fhe";
import { OPERATOR_UNTIL, PRICE_DECIMALS, REQUEST_SECONDS, escrow, expectStatus, hashOf, isAccepted, now, sealedCall, seconds, send, statusOf, type Sub } from "./run-kit";

export type LoanTerms = {
  borrower: Address;
  auditor: { account: Address; seconds: number } | null;
  feed: Address;
  amounts: [principal: bigint, fee: bigint, initBps: bigint, callBps: bigint, liqBps: bigint, totalCap: bigint];
  cureSeconds: number;
  penaltyBps: number;
};

const TERM_SECONDS = 30 * 86400;
const MAX_PRICE_AGE = 86400;
const ZERO_HANDLE: Hex = `0x${"0".repeat(64)}`;
const NOBODY: Address = `0x${"0".repeat(40)}`;

export const newKey = (known?: Hex) => known ?? generatePrivateKey();

export const grantSub = (label: string, said: string): Sub => ({
  key: "grant",
  label,
  work: async (run) => {
    const res = await fetch("/api/live/grant", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ lender: privateKeyToAddress(run.keys!.lender), borrower: privateKeyToAddress(run.keys!.borrower) }),
    });
    const body = await res.json().catch(() => ({ error: "The demo answered too slowly. Try this step again: it will not send the funds twice." }));
    if (!res.ok || !body.hashes) throw new Error(body.error ?? "The demo could not send the test funds.");
    return { hash: body.hashes[0], patch: { pool: body.returnTo }, said };
  },
});

async function holdsSealed(token: Address, account: Address) {
  return (await publicClient.readContract({ address: token, abi: ctokenAbi, functionName: "confidentialBalanceOf", args: [account] })) !== ZERO_HANDLE;
}

export async function wrapBnb(wallet: WalletClient, amount: bigint) {
  const to = wallet.account!.address;
  if (await holdsSealed(ADDR.cwbnb, to)) return undefined;
  const held = await publicClient.readContract({ address: ADDR.wbnb, abi: erc20Abi, functionName: "balanceOf", args: [to] });
  if (held < amount) await send(wallet, { address: ADDR.wbnb, abi: erc20Abi, functionName: "deposit", value: amount });
  await send(wallet, { address: ADDR.wbnb, abi: erc20Abi, functionName: "approve", args: [ADDR.cwbnb, amount] });
  return hashOf(wallet, { address: ADDR.cwbnb, abi: ctokenAbi, functionName: "wrap", args: [to, amount] });
}

export async function mintUsdc(wallet: WalletClient, amount: bigint) {
  const to = wallet.account!.address;
  if (await holdsSealed(ADDR.cusdc, to)) return undefined;
  await send(wallet, { address: ADDR.usdc, abi: erc20Abi, functionName: "mint", args: [to, amount] });
  await send(wallet, { address: ADDR.usdc, abi: erc20Abi, functionName: "approve", args: [ADDR.cusdc, amount] });
  return hashOf(wallet, { address: ADDR.cusdc, abi: ctokenAbi, functionName: "wrap", args: [to, amount] });
}

export const allowEscrow = (wallet: WalletClient, token: Address) =>
  hashOf(wallet, { address: token, abi: ctokenAbi, functionName: "setOperator", args: [ADDR.escrow, OPERATOR_UNTIL] });

export async function makeFeed(wallet: WalletClient, usd: bigint) {
  const hash = await hashOf(wallet, { address: ADDR.demoFeeds, abi: demoFeedsAbi, functionName: "create", args: [usd * PRICE_DECIMALS] });
  return { hash, feed: await readDemoFeed(wallet.account!.address) };
}

export async function openLoan(lender: WalletClient, t: LoanTerms) {
  const sealed = await encrypt64With(lender, t.amounts);
  const params = {
    borrower: t.borrower,
    auditor: t.auditor?.account ?? NOBODY,
    auditorUntil: t.auditor ? BigInt(now() + t.auditor.seconds) : 0n,
    collateralToken: ADDR.cwbnb,
    debtToken: ADDR.cusdc,
    priceFeed: t.feed,
    cureWindow: t.cureSeconds,
    term: TERM_SECONDS,
    maxPriceAge: MAX_PRICE_AGE,
    penaltyBps: t.penaltyBps,
  };
  const receipt = await send(lender, { ...escrow, functionName: "open", args: [params, ...sealed.handles, sealed.proof] });
  const [event] = parseEventLogs({ abi: escrowAbi, eventName: "Opened", logs: receipt.logs });
  if (!event) throw new Error("The open transaction carried no Opened event.");
  return { hash: receipt.transactionHash, id: Number(event.args.id) };
}

export async function acceptLoan(borrower: WalletClient, id: number) {
  if (await isAccepted(id)) return {};
  const termsHash = await publicClient.readContract({ ...escrow, functionName: "termsHashOf", args: [BigInt(id)] });
  return { hash: await hashOf(borrower, { ...escrow, functionName: "accept", args: [BigInt(id), termsHash] }) };
}

export const collateralHandle = (id: number) => publicClient.readContract({ ...escrow, functionName: "collateralOf", args: [BigInt(id)] }) as Promise<Hex>;

export const postCollateral = (borrower: WalletClient, id: number, amount: bigint) =>
  sealedCall(borrower, [amount], (h, p) => ({ ...escrow, functionName: "postCollateral", args: [BigInt(id), h[0], p] }));

export async function drawLoan(borrower: WalletClient, id: number) {
  if ((await statusOf(id)) === "Active") return {};
  const hash = await hashOf(borrower, { ...escrow, functionName: "draw", args: [BigInt(id)] });
  await expectStatus(id, "Active");
  return { hash };
}

export const repayLoan = (borrower: WalletClient, id: number, amount: bigint) =>
  sealedCall(borrower, [amount], (h, p) => ({ ...escrow, functionName: "repay", args: [BigInt(id), h[0], p] }));

export const askToClose = (borrower: WalletClient, id: number) => hashOf(borrower, { ...escrow, functionName: "requestCheck", args: [BigInt(id), CHECK.Close] });

export async function settleClose(borrower: WalletClient, id: number) {
  if ((await statusOf(id)) === "Closed") return null;
  const closing = () => publicClient.readContract({ ...escrow, functionName: "closingOf", args: [BigInt(id)] }) as Promise<[bigint, Hex]>;
  if (Number((await closing())[0]) + REQUEST_SECONDS <= now()) await askToClose(borrower, id);
  const [, handle] = await closing();
  const t0 = Date.now();
  const { result, proof } = await revealBit(handle, borrower);
  const took = seconds(t0);
  const hash = await hashOf(borrower, { ...escrow, functionName: "settleClose", args: [BigInt(id), result, proof] });
  await expectStatus(id, "Closed");
  return { hash, result, took };
}

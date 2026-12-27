"use client";

import { parseEventLogs, type Abi, type Address, type Hex, type WalletClient } from "viem";
import { generatePrivateKey, privateKeyToAddress } from "viem/accounts";
import { bscTestnet } from "viem/chains";
import { ctokenAbi, demoFeedsAbi, erc20Abi, feedAbi } from "./abi";
import { CHECK, publicClient, readAgreement, readDemoFeed, readPending, type Status } from "./chain";
import { ADDR, DEMO_AUDITOR, NO_CAP } from "./config";
import { escrowAbi } from "./escrow-abi";
import { encrypt64With, localWallet, revealBit, unseal } from "./fhe";
import { short } from "./format";
import { whileNodesBusy } from "./rpc";

export type Action = "wallets" | "start" | "fund" | "check" | "drop" | "topup" | "lapse" | "repay";
export type Stage = null | "ready" | "open" | "active" | "checked" | "called" | "cured" | "closed" | "liquidated";
export type Item = { key: string; label: string; state: "todo" | "running" | "done" | "failed"; hash?: string; said?: string };
export type Run = {
  keys: { lender: Hex; borrower: Hex } | null;
  stage: Stage;
  id: number | null;
  feed: Address | null;
  pool: { lender: Address; borrower: Address } | null;
  cureDeadline: number | null;
  done: string[];
  steps: Partial<Record<Action, Item[]>>;
  error: string | null;
};
type Out = { hash?: string; said?: string; patch?: Partial<Run> };
type Sub = { key: string; label: string; work: (run: Run) => Promise<Out> };
type Call = { address: Address; abi: Abi; functionName: string; args?: readonly unknown[]; value?: bigint };

export const TERMS = {
  principal: 1_000_000n,
  fee: 10_000n,
  collateral: 3_000n,
  topUp: 400n,
  initBps: 17_400n,
  callBps: 15_300n,
  liqBps: 14_300n,
  penaltyBps: 500,
  cureSeconds: 60,
  openUsd: 600n,
  dropUsd: 500n,
};
const GAS_PRICE = 100_000_000n;
const TRANSFER_GAS = 21_000n;
const RECEIPT_POLL_MS = 1000;
const RECEIPT_TIMEOUT_MS = 120_000;
const STATUS_WAIT_MS = 15_000;
const SEAL_SECONDS = 840;
const OPERATOR_UNTIL = 2 ** 48 - 1;
const AUDITOR_SECONDS = 7 * 86400;
const PRICE_DECIMALS = 10n ** 8n;
const WBNB_PER_UNIT = 10n ** 12n;
const LENDER_USDC = TERMS.principal;
const BORROWER_USDC = TERMS.fee * 2n;
const BORROWER_WBNB = (TERMS.collateral + TERMS.topUp) * WBNB_PER_UNIT;

export const FLOW: Record<Action, { from: Stage[]; to: Stage }> = {
  wallets: { from: [null], to: "ready" },
  start: { from: ["ready"], to: "open" },
  fund: { from: ["open"], to: "active" },
  check: { from: ["active"], to: "checked" },
  drop: { from: ["checked"], to: "called" },
  topup: { from: ["called"], to: "cured" },
  lapse: { from: ["called"], to: "liquidated" },
  repay: { from: ["cured"], to: "closed" },
};
export const EMPTY: Run = { keys: null, stage: null, id: null, feed: null, pool: null, cureDeadline: null, done: [], steps: {}, error: null };

const escrow = { address: ADDR.escrow, abi: escrowAbi as Abi } as const;
const nonces = new Map<string, number>();
const BUSY_TRIES = 8;
const BUSY_PAUSE_MS = 2_500;
const seconds = (since: number) => ((Date.now() - since) / 1000).toFixed(1);
const now = () => Math.floor(Date.now() / 1000);

export function walletsOf(run: Run) {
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

async function both<A, B>(a: Promise<A>, b: Promise<B>): Promise<[A, B]> {
  const [x, y] = await Promise.allSettled([a, b]);
  if (x.status === "rejected") throw x.reason;
  if (y.status === "rejected") throw y.reason;
  return [x.value, y.value];
}

function send(wallet: WalletClient, call: Call) {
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

const hashOf = async (wallet: WalletClient, call: Call) => (await send(wallet, call)).transactionHash;

const statusOf = async (id: number) => (await readAgreement(BigInt(id))).status;

async function expectStatus(id: number, want: Status) {
  const until = Date.now() + STATUS_WAIT_MS;
  let got = await statusOf(id);
  while (got !== want && Date.now() < until) {
    await new Promise((r) => setTimeout(r, RECEIPT_POLL_MS));
    got = await statusOf(id);
  }
  if (got !== want) throw new Error(`The escrow says ${got}, expected ${want}.`);
}

const isAccepted = (id: number) => publicClient.readContract({ ...escrow, functionName: "isAccepted", args: [BigInt(id)] });

async function publishOnce(wallet: WalletClient, id: number) {
  const check = await readPending(BigInt(id), wallet.account!.address);
  if (check.publishedAt > 0) return {};
  const expired = check.kind === "None" || check.requestedAt + SEAL_SECONDS <= now();
  if (expired) await hashOf(wallet, { ...escrow, functionName: "requestCheck", args: [BigInt(id), CHECK.Call] });
  return { hash: await hashOf(wallet, { ...escrow, functionName: "publish", args: [BigInt(id)] }) };
}

async function sealedCall(wallet: WalletClient, values: bigint[], call: (handles: Hex[], proof: Hex) => Call, contract?: Address) {
  const sealed = await encrypt64With(wallet, values, contract);
  return hashOf(wallet, call(sealed.handles, sealed.proof));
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

async function settleSeizure(wallet: WalletClient, id: number) {
  const [, handle] = (await publicClient.readContract({ ...escrow, functionName: "seizingOf", args: [BigInt(id)] })) as [bigint, Hex];
  const t0 = Date.now();
  const { result, proof } = await revealBit(handle, wallet);
  const took = seconds(t0);
  return { took, hash: await hashOf(wallet, { ...escrow, functionName: "settleSeize", args: [BigInt(id), result, proof] }) };
}

function sweep(wallet: WalletClient, to: Address) {
  const account = wallet.account!;
  return inTurn(account.address, async () => {
    const spare = (await publicClient.getBalance({ address: account.address })) - TRANSFER_GAS * GAS_PRICE;
    if (spare <= 0n) return;
    nonces.delete(account.address);
    const hash = await wallet.sendTransaction({ account, chain: bscTestnet, to, value: spare, gas: TRANSFER_GAS, gasPrice: GAS_PRICE });
    await publicClient.waitForTransactionReceipt({ hash, pollingInterval: RECEIPT_POLL_MS, timeout: RECEIPT_TIMEOUT_MS });
  });
}

const setPrice = (usd: bigint): Sub => ({
  key: "price",
  label: `Lender moves its demo price feed to BNB = $${usd}`,
  work: async (run) => ({ hash: await hashOf(walletsOf(run).lender, { address: run.feed!, abi: feedAbi, functionName: "set", args: [usd * PRICE_DECIMALS] }) }),
});

const request = (who: "lender" | "borrower", label: string, said?: string): Sub => ({
  key: "request",
  label,
  work: async (run) => ({ hash: await hashOf(walletsOf(run)[who], { ...escrow, functionName: "requestCheck", args: [BigInt(run.id!), CHECK.Call] }), said }),
});

const read = (who: "lender" | "borrower", expectShort: boolean, said: (took: string) => string): Sub => ({
  key: "read",
  label: `This browser signs as the ${who} and decrypts the answer`,
  work: async (run) => {
    const { short: isShort, took } = await readBit(walletsOf(run)[who], run.id!);
    if (isShort !== expectShort) throw new Error(`The sealed answer was ${isShort ? "short" : "covered"}, the demo expected the opposite.`);
    return { said: said(took) };
  },
});

const publish = (who: "lender" | "borrower"): Sub => ({
  key: "publish",
  label: `The ${who} publishes the answer`,
  work: async (run) => ({
    ...(await publishOnce(walletsOf(run)[who], run.id!)),
    said: "From this transaction on, anyone may ask Zama's KMS to decrypt this one bit. Nothing else becomes public.",
  }),
});

const settle = (who: "lender" | "borrower", label: string, want: Status, said: (bit: boolean, took: string) => string, patch: (id: number) => Promise<Partial<Run>>): Sub => ({
  key: "settle",
  label,
  work: async (run) => {
    if ((await statusOf(run.id!)) === want) return { patch: await patch(run.id!) };
    const { bit, took, hash } = await settleBit(walletsOf(run)[who], run.id!);
    await expectStatus(run.id!, want);
    return { hash, said: said(bit, took), patch: await patch(run.id!) };
  },
});

const cureDeadline = async (id: number) => ({ cureDeadline: (await readAgreement(BigInt(id))).cureDeadline });
const noDeadline = async () => ({ cureDeadline: null });

const RETURN_GAS: Sub = {
  key: "return",
  label: "Both wallets send their unspent test BNB back to the demo",
  work: async (run) => {
    const { lender, borrower } = walletsOf(run);
    await both(sweep(lender, run.pool!.lender), sweep(borrower, run.pool!.borrower));
    return {};
  },
};

export const PLANS: Record<Action, Sub[]> = {
  wallets: [
    {
      key: "make",
      label: "This browser makes two wallets, a lender and a borrower",
      work: async (run) => {
        const keys = run.keys ?? { lender: generatePrivateKey(), borrower: generatePrivateKey() };
        return {
          patch: { keys },
          said: `Lender ${short(privateKeyToAddress(keys.lender))}, borrower ${short(privateKeyToAddress(keys.borrower))}. The keys stay in this tab and are gone when you close it.`,
        };
      },
    },
    {
      key: "grant",
      label: "The demo sends both wallets test BNB for gas",
      work: async (run) => {
        const res = await fetch("/api/live/grant", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ lender: privateKeyToAddress(run.keys!.lender), borrower: privateKeyToAddress(run.keys!.borrower) }),
        });
        const body = await res.json().catch(() => ({ error: "The demo answered too slowly. Try this step again: it will not send the funds twice." }));
        if (!res.ok || !body.hashes) throw new Error(body.error ?? "The demo could not send the test funds.");
        return {
          hash: body.hashes[0],
          patch: { pool: body.returnTo },
          said: "Two plain transfers of test BNB, enough for gas and for the borrower's collateral. This is the only thing our server does in this run.",
        };
      },
    },
    {
      key: "collateral",
      label: "The borrower wraps test BNB into confidential cWBNB",
      work: async (run) => {
        const { borrower } = walletsOf(run);
        const to = borrower.account.address;
        const held = await publicClient.readContract({ address: ADDR.wbnb, abi: erc20Abi, functionName: "balanceOf", args: [to] });
        if (held < BORROWER_WBNB) await send(borrower, { address: ADDR.wbnb, abi: erc20Abi, functionName: "deposit", value: BORROWER_WBNB });
        await send(borrower, { address: ADDR.wbnb, abi: erc20Abi, functionName: "approve", args: [ADDR.cwbnb, BORROWER_WBNB] });
        return { hash: await hashOf(borrower, { address: ADDR.cwbnb, abi: ctokenAbi, functionName: "wrap", args: [to, BORROWER_WBNB] }) };
      },
    },
    {
      key: "tokens",
      label: "Both wallets mint and wrap their own test cUSDC",
      work: async (run) => {
        const { lender, borrower } = walletsOf(run);
        const usdc = async (wallet: WalletClient, amount: bigint) => {
          const to = wallet.account!.address;
          await send(wallet, { address: ADDR.usdc, abi: erc20Abi, functionName: "mint", args: [to, amount] });
          await send(wallet, { address: ADDR.usdc, abi: erc20Abi, functionName: "approve", args: [ADDR.cusdc, amount] });
          return hashOf(wallet, { address: ADDR.cusdc, abi: ctokenAbi, functionName: "wrap", args: [to, amount] });
        };
        const [hash] = await both(usdc(lender, LENDER_USDC), usdc(borrower, BORROWER_USDC));
        return {
          hash,
          said: "1 cUSDC for the lender, 0.0034 cWBNB and 0.02 cUSDC for the borrower. Wrapping is the last moment an amount is public: from here on every amount is a ciphertext.",
        };
      },
    },
    {
      key: "operators",
      label: "Both wallets let the escrow move their tokens",
      work: async (run) => {
        const { lender, borrower } = walletsOf(run);
        const allow = (token: Address) => ({ address: token, abi: ctokenAbi, functionName: "setOperator", args: [ADDR.escrow, OPERATOR_UNTIL] });
        const [hash] = await both(hashOf(lender, allow(ADDR.cusdc)), hashOf(borrower, allow(ADDR.cwbnb)).then(() => hashOf(borrower, allow(ADDR.cusdc))));
        return { hash };
      },
    },
    {
      key: "feed",
      label: "The lender creates a demo price feed that it controls",
      work: async (run) => {
        const { lender } = walletsOf(run);
        const hash = await hashOf(lender, { address: ADDR.demoFeeds, abi: demoFeedsAbi, functionName: "create", args: [TERMS.openUsd * PRICE_DECIMALS] });
        return { hash, patch: { feed: await readDemoFeed(lender.account.address) }, said: `BNB starts at $${TERMS.openUsd}. A real loan would read Chainlink; the demo feed lets you move the price yourself.` };
      },
    },
  ],
  start: [
    {
      key: "open",
      label: "This browser encrypts six terms and the lender opens the agreement",
      work: async (run) => {
        const { lender, borrower } = walletsOf(run);
        const sealed = await encrypt64With(lender, [TERMS.principal, TERMS.fee, TERMS.initBps, TERMS.callBps, TERMS.liqBps, NO_CAP]);
        const params = {
          borrower: borrower.account.address,
          auditor: DEMO_AUDITOR.address,
          auditorUntil: BigInt(now() + AUDITOR_SECONDS),
          collateralToken: ADDR.cwbnb,
          debtToken: ADDR.cusdc,
          priceFeed: run.feed!,
          cureWindow: TERMS.cureSeconds,
          term: 30 * 86400,
          maxPriceAge: 86400,
          penaltyBps: TERMS.penaltyBps,
        };
        const receipt = await send(lender, { ...escrow, functionName: "open", args: [params, ...sealed.handles, sealed.proof] });
        const [event] = parseEventLogs({ abi: escrowAbi, eventName: "Opened", logs: receipt.logs });
        if (!event) throw new Error("The open transaction carried no Opened event.");
        return {
          hash: receipt.transactionHash,
          patch: { id: Number(event.args.id) },
          said: "Principal, fee, three ratio lines and a borrowing cap left this tab as ciphertexts. The transaction shows who lends to whom and in which tokens, and no amount.",
        };
      },
    },
    {
      key: "accept",
      label: "Borrower accepts the exact terms hash",
      work: async (run) => {
        if (await isAccepted(run.id!)) return {};
        const termsHash = await publicClient.readContract({ ...escrow, functionName: "termsHashOf", args: [BigInt(run.id!)] });
        return { hash: await hashOf(walletsOf(run).borrower, { ...escrow, functionName: "accept", args: [BigInt(run.id!), termsHash] }) };
      },
    },
  ],
  fund: [
    {
      key: "post",
      label: "This browser encrypts the collateral amount and the borrower posts it",
      work: async (run) => ({
        hash: await sealedCall(walletsOf(run).borrower, [TERMS.collateral], (h, p) => ({ ...escrow, functionName: "postCollateral", args: [BigInt(run.id!), h[0], p] })),
      }),
    },
    {
      key: "draw",
      label: "Borrower draws the loan",
      work: async (run) => {
        if ((await statusOf(run.id!)) === "Active") return {};
        const hash = await hashOf(walletsOf(run).borrower, { ...escrow, functionName: "draw", args: [BigInt(run.id!)] });
        await expectStatus(run.id!, "Active");
        return { hash, said: "The escrow compared collateral with the opening line under encryption, then paid out. The chain saw a draw, not how much." };
      },
    },
  ],
  check: [
    request("lender", "Lender asks: is the loan below the call line?", "The answer now exists on chain only as a ciphertext that the two parties and the auditor may read."),
    read("lender", false, (took) => `Covered. Read in ${took} s through Zama's KMS. The lender publishes nothing, so the public status does not move and nobody else learns that a check happened to pass.`),
  ],
  drop: [
    setPrice(TERMS.dropUsd),
    request("lender", "Lender asks again: below the call line?"),
    read("lender", true, (took) => `Short. Read in ${took} s. So far only the lender knows.`),
    publish("lender"),
    settle(
      "lender",
      "Zama's KMS signs the bit and the escrow starts a margin call",
      "MarginCall",
      (bit, took) => `Public bit = ${Number(bit)}, decrypted in ${took} s. The borrower has ${TERMS.cureSeconds} seconds to top up. The ratio, the debt and the collateral are still sealed.`,
      cureDeadline,
    ),
  ],
  topup: [
    {
      key: "post",
      label: "This browser encrypts the top-up and the borrower posts it",
      work: async (run) => ({
        hash: await sealedCall(walletsOf(run).borrower, [TERMS.topUp], (h, p) => ({ ...escrow, functionName: "postCollateral", args: [BigInt(run.id!), h[0], p] })),
        said: "An observer cannot tell this top-up from a top-up of zero. Only a new check can clear the call.",
      }),
    },
    request("borrower", "Borrower asks for a new check"),
    read("borrower", false, (took) => `Covered again. Read in ${took} s.`),
    publish("borrower"),
    settle("borrower", "Zama's KMS signs the bit and the escrow ends the margin call", "Active", (bit, took) => `Public bit = ${Number(bit)}, decrypted in ${took} s. The loan is active again.`, noDeadline),
  ],
  lapse: [
    {
      key: "wait",
      label: `Borrower does nothing until the ${TERMS.cureSeconds}-second window closes`,
      work: async (run) => {
        const left = (run.cureDeadline ?? 0) + 3 - now();
        if (left > 0) await new Promise((r) => setTimeout(r, left * 1000));
        return {};
      },
    },
    request("lender", "Lender checks the call line once more"),
    read("lender", true, (took) => `Still short. Read in ${took} s.`),
    publish("lender"),
    settle("lender", "Zama's KMS signs the bit and the loan becomes liquidatable", "Liquidatable", (bit, took) => `Public bit = ${Number(bit)}, decrypted in ${took} s. The window is over.`, async () => ({})),
    {
      key: "liquidate",
      label: "Lender liquidates",
      work: async (run) => {
        if ((await readAgreement(BigInt(run.id!))).seizingAt > 0) return {};
        return {
          hash: await hashOf(walletsOf(run).lender, { ...escrow, functionName: "liquidate", args: [BigInt(run.id!)] }),
          said: "The escrow computed the seized amount and the refund under encryption and published one bit: is the loan still short right now?",
        };
      },
    },
    {
      key: "seize",
      label: "Zama's KMS confirms and the escrow splits the collateral",
      work: async (run) => {
        if ((await statusOf(run.id!)) === "Liquidated") return { patch: { cureDeadline: null } };
        const { took, hash } = await settleSeizure(walletsOf(run).lender, run.id!);
        await expectStatus(run.id!, "Liquidated");
        return { hash, patch: { cureDeadline: null }, said: `Confirmed in ${took} s. The lender received debt plus a 5% penalty in cWBNB and the borrower the rest. Both transfers carry encrypted amounts.` };
      },
    },
    RETURN_GAS,
  ],
  repay: [
    {
      key: "repay",
      label: "This browser encrypts the repayment and the borrower sends it",
      work: async (run) => ({
        hash: await sealedCall(walletsOf(run).borrower, [TERMS.principal + TERMS.fee], (h, p) => ({ ...escrow, functionName: "repay", args: [BigInt(run.id!), h[0], p] })),
      }),
    },
    {
      key: "close",
      label: "Borrower asks the escrow to confirm the debt is zero",
      work: async (run) => ({ hash: await hashOf(walletsOf(run).borrower, { ...escrow, functionName: "requestCheck", args: [BigInt(run.id!), CHECK.Close] }) }),
    },
    {
      key: "settle",
      label: "Zama's KMS signs \"repaid\" and the escrow returns the collateral",
      work: async (run) => {
        const { borrower } = walletsOf(run);
        if ((await statusOf(run.id!)) === "Closed") return {};
        const [, handle] = (await publicClient.readContract({ ...escrow, functionName: "closingOf", args: [BigInt(run.id!)] })) as [bigint, Hex];
        const t0 = Date.now();
        const { result, proof } = await revealBit(handle, borrower);
        const took = seconds(t0);
        const hash = await hashOf(borrower, { ...escrow, functionName: "settleClose", args: [BigInt(run.id!), result, proof] });
        await expectStatus(run.id!, "Closed");
        return { hash, said: `Public bit = ${Number(result)}, decrypted in ${took} s. The loan is closed and its size was never published.` };
      },
    },
    RETURN_GAS,
  ],
};

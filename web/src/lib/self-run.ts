"use client";

import { privateKeyToAddress } from "viem/accounts";
import { feedAbi } from "./abi";
import { readAgreement } from "./chain";
import { ADDR, DEMO_AUDITOR, NO_CAP } from "./config";
import { createRun } from "./create-run";
import { short } from "./format";
import { acceptLoan, allowEscrow, askToClose, drawLoan, grantSub, makeFeed, mintUsdc, newKey, openLoan, postCollateral, repayLoan, settleClose, wrapBnb } from "./loan-steps";
import {
  AUDITOR_SECONDS,
  PRICE_DECIMALS,
  RETURN_GAS,
  WBNB_PER_UNIT,
  both,
  cureDeadline,
  escrow,
  expectStatus,
  hashOf,
  noDeadline,
  now,
  publish,
  read,
  request,
  settle,
  settleSeizure,
  statusOf,
  walletsOf,
  type Flow,
  type Sub,
} from "./run-kit";

export type Action = "wallets" | "start" | "fund" | "check" | "drop" | "topup" | "lapse" | "repay";
export type Stage = "ready" | "open" | "active" | "checked" | "called" | "cured" | "closed" | "liquidated";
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
const LENDER_USDC = TERMS.principal;
const BORROWER_USDC = TERMS.fee * 2n;
const BORROWER_WBNB = (TERMS.collateral + TERMS.topUp) * WBNB_PER_UNIT;

export const FLOW: Flow<Action, Stage> = {
  wallets: { from: [null], to: "ready" },
  start: { from: ["ready"], to: "open" },
  fund: { from: ["open"], to: "active" },
  check: { from: ["active"], to: "checked" },
  drop: { from: ["checked"], to: "called" },
  topup: { from: ["called"], to: "cured" },
  lapse: { from: ["called"], to: "liquidated" },
  repay: { from: ["cured"], to: "closed" },
};

const setPrice = (usd: bigint): Sub => ({
  key: "price",
  label: `Lender moves its demo price feed to BNB = $${usd}`,
  work: async (run) => ({ hash: await hashOf(walletsOf(run).lender, { address: run.feed!, abi: feedAbi, functionName: "set", args: [usd * PRICE_DECIMALS] }) }),
});

export const PLANS: Record<Action, Sub[]> = {
  wallets: [
    {
      key: "make",
      label: "This browser makes two wallets, a lender and a borrower",
      work: async (run) => {
        const keys = run.keys ?? { lender: newKey(), borrower: newKey() };
        return {
          patch: { keys },
          said: `Lender ${short(privateKeyToAddress(keys.lender))}, borrower ${short(privateKeyToAddress(keys.borrower))}. The keys stay in this tab and are gone when you close it.`,
        };
      },
    },
    grantSub(
      "The demo sends both wallets test BNB for gas",
      "Two plain transfers of test BNB, enough for gas and for the borrower's collateral. This is the only thing our server does in this run.",
    ),
    {
      key: "collateral",
      label: "The borrower wraps test BNB into confidential cWBNB",
      work: async (run) => ({ hash: await wrapBnb(walletsOf(run).borrower, BORROWER_WBNB) }),
    },
    {
      key: "tokens",
      label: "Both wallets mint and wrap their own test cUSDC",
      work: async (run) => {
        const { lender, borrower } = walletsOf(run);
        const [hash] = await both(mintUsdc(lender, LENDER_USDC), mintUsdc(borrower, BORROWER_USDC));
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
        const [hash] = await both(allowEscrow(lender, ADDR.cusdc), allowEscrow(borrower, ADDR.cwbnb).then(() => allowEscrow(borrower, ADDR.cusdc)));
        return { hash };
      },
    },
    {
      key: "feed",
      label: "The lender creates a demo price feed that it controls",
      work: async (run) => {
        const { hash, feed } = await makeFeed(walletsOf(run).lender, TERMS.openUsd);
        return { hash, patch: { feed }, said: `BNB starts at $${TERMS.openUsd}. A real loan would read Chainlink; the demo feed lets you move the price yourself.` };
      },
    },
  ],
  start: [
    {
      key: "open",
      label: "This browser encrypts six terms and the lender opens the agreement",
      work: async (run) => {
        const { lender, borrower } = walletsOf(run);
        const { hash, id } = await openLoan(lender, {
          borrower: borrower.account.address,
          auditor: { account: DEMO_AUDITOR.address, seconds: AUDITOR_SECONDS },
          feed: run.feed!,
          amounts: [TERMS.principal, TERMS.fee, TERMS.initBps, TERMS.callBps, TERMS.liqBps, NO_CAP],
          cureSeconds: TERMS.cureSeconds,
          penaltyBps: TERMS.penaltyBps,
        });
        return {
          hash,
          patch: { id },
          said: "Principal, fee, three ratio lines and a borrowing cap left this tab as ciphertexts. The transaction shows who lends to whom and in which tokens, and no amount.",
        };
      },
    },
    {
      key: "accept",
      label: "Borrower accepts the exact terms hash",
      work: (run) => acceptLoan(walletsOf(run).borrower, run.id!),
    },
  ],
  fund: [
    {
      key: "post",
      label: "This browser encrypts the collateral amount and the borrower posts it",
      work: async (run) => ({ hash: await postCollateral(walletsOf(run).borrower, run.id!, TERMS.collateral) }),
    },
    {
      key: "draw",
      label: "Borrower draws the loan",
      work: async (run) => ({
        ...(await drawLoan(walletsOf(run).borrower, run.id!)),
        said: "The escrow compared collateral with the opening line under encryption, then paid out. The chain saw a draw, not how much.",
      }),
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
        hash: await postCollateral(walletsOf(run).borrower, run.id!, TERMS.topUp),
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
      work: async (run) => ({ hash: await repayLoan(walletsOf(run).borrower, run.id!, TERMS.principal + TERMS.fee) }),
    },
    {
      key: "close",
      label: "Borrower asks the escrow to confirm the debt is zero",
      work: async (run) => ({ hash: await askToClose(walletsOf(run).borrower, run.id!) }),
    },
    {
      key: "settle",
      label: "Zama's KMS signs \"repaid\" and the escrow returns the collateral",
      work: async (run) => {
        const closed = await settleClose(walletsOf(run).borrower, run.id!);
        if (!closed) return {};
        return { hash: closed.hash, said: `Public bit = ${Number(closed.result)}, decrypted in ${closed.took} s. The loan is closed and its size was never published.` };
      },
    },
    RETURN_GAS,
  ],
};

export const useSelfRun = createRun("calpix.self-run.v1", FLOW, PLANS);

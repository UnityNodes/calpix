"use client";

import { parseAbi, parseEther, type Hex } from "viem";
import { privateKeyToAddress } from "viem/accounts";
import { readOwed, publicClient } from "./chain";
import { ADDR, NO_CAP } from "./config";
import { CAP_FLOW, CAP_TERMS, debtPerLoan, totalAfterBoth, totalAfterRepay, type CapAction } from "./cap-terms";
import { createRun } from "./create-run";
import { ACL_ADDRESS, localWallet, unseal } from "./fhe";
import { short, units } from "./format";
import { acceptLoan, allowEscrow, askToClose, collateralHandle, drawLoan, grantSub, makeFeed, mintUsdc, newKey, openLoan, postCollateral, repayLoan, settleClose, wrapBnb } from "./loan-steps";
import { RETURN_GAS, WBNB_PER_UNIT, both, cureDeadline, noDeadline, publish, read, request, seconds, settle, shareGas, walletsOf, type Facts, type Sub } from "./run-kit";

type LoanKey = "id" | "otherId";

const SECOND_LENDER_GAS = parseEther("0.0007");
const BORROWER_USDC = CAP_TERMS.fee * 4n;
const aclAbi = parseAbi(["function persistAllowed(bytes32 handle, address account) view returns (bool)"]);

export function capWalletsOf(run: Pick<Facts, "keys">) {
  if (!run.keys?.second) throw new Error("This tab has no second lender yet.");
  return { ...walletsOf(run), second: localWallet(run.keys.second) };
}

const openSub = (key: LoanKey, cap: bigint, label: string, said: string): Sub => ({
  key: "open",
  label,
  work: async (run) => {
    const { lender, second, borrower } = capWalletsOf(run);
    const { hash, id } = await openLoan(key === "id" ? lender : second, {
      borrower: borrower.account.address,
      auditor: null,
      feed: run.feed!,
      amounts: [CAP_TERMS.principal, CAP_TERMS.fee, CAP_TERMS.initBps, CAP_TERMS.callBps, CAP_TERMS.liqBps, cap],
      cureSeconds: CAP_TERMS.cureSeconds,
      penaltyBps: CAP_TERMS.penaltyBps,
    });
    return { hash, patch: { [key]: id }, said };
  },
});

const takeSubs = (key: LoanKey, acceptLabel: string): Sub[] => [
  {
    key: "accept",
    label: acceptLabel,
    work: async (run) => {
      const accepted = await acceptLoan(walletsOf(run).borrower, run[key]!);
      return { ...accepted, patch: { seen: { ...run.seen, [key]: await collateralHandle(run[key]!) } } };
    },
  },
  {
    key: "post",
    label: "This browser encrypts the collateral amount and the borrower posts it",
    work: async (run) => {
      if ((await collateralHandle(run[key]!)) !== run.seen[key]) return {};
      return { hash: await postCollateral(walletsOf(run).borrower, run[key]!, CAP_TERMS.collateral) };
    },
  },
  { key: "draw", label: "Borrower draws the loan", work: (run) => drawLoan(walletsOf(run).borrower, run[key]!) },
];

const totalSub = (expected: bigint): Sub => ({
  key: "total",
  label: "This browser signs as the borrower and decrypts its own total",
  work: async (run) => {
    const { borrower } = walletsOf(run);
    const handle = await readOwed(borrower.account.address, ADDR.cusdc);
    const t0 = Date.now();
    const total = (await unseal(borrower, [{ handle, contract: ADDR.escrow }]))[handle];
    if (total !== expected) throw new Error(`The borrower's total is ${units(total)} cUSDC, the demo expected ${units(expected)}.`);
    return { patch: { totalOwed: Number(total) }, said: `${units(total)} cUSDC against a cap of ${units(CAP_TERMS.cap)}. Read in ${seconds(t0)} s. The escrow added up the two loans as ciphertexts.` };
  },
});

const hiddenSub: Sub = {
  key: "hidden",
  label: "Ask Zama's access list who may read that total",
  work: async (run) => {
    const { lender, second, borrower } = capWalletsOf(run);
    const handle = await readOwed(borrower.account.address, ADDR.cusdc);
    const mayRead = (account: Hex) => publicClient.readContract({ address: ACL_ADDRESS, abi: aclAbi, functionName: "persistAllowed", args: [handle, account] });
    const [a, b, owner] = await Promise.all([lender, second, borrower].map((w) => mayRead(w.account.address)));
    if (a || b || !owner) throw new Error("The access list does not match the design: only the borrower should read the total.");
    return { patch: { seen: { ...run.seen, total: handle } }, said: "Borrower: yes. Lender A: no. Lender B: no. This is the on-chain list Zama's KMS checks before it decrypts anything." };
  },
};

const closeSubs = (key: LoanKey, name: string): Sub[] => [
  {
    key: `repay-${key}`,
    label: `Borrower repays what is left to ${name}`,
    work: async (run) => ({ hash: await repayLoan(walletsOf(run).borrower, run[key]!, debtPerLoan) }),
  },
  {
    key: `ask-${key}`,
    label: "Borrower asks the escrow to confirm the debt is zero",
    work: async (run) => ({ hash: await askToClose(walletsOf(run).borrower, run[key]!) }),
  },
  {
    key: `close-${key}`,
    label: `Zama's KMS signs "repaid" and the collateral comes back`,
    work: async (run) => {
      const closed = await settleClose(walletsOf(run).borrower, run[key]!);
      return closed ? { hash: closed.hash, said: `Public bit = ${Number(closed.result)}, decrypted in ${closed.took} s.` } : {};
    },
  },
];

export const CAP_PLANS: Record<CapAction, Sub[]> = {
  wallets: [
    {
      key: "make",
      label: "This browser makes three wallets: lender A, lender B and a borrower",
      work: async (run) => {
        const keys = { lender: newKey(run.keys?.lender), second: newKey(run.keys?.second), borrower: newKey(run.keys?.borrower) };
        const [a, b, c] = [keys.lender, keys.second, keys.borrower].map((k) => short(privateKeyToAddress(k)));
        return { patch: { keys }, said: `Lender A ${a}, lender B ${b}, borrower ${c}. The keys stay in this tab and are gone when you close it.` };
      },
    },
    grantSub("The demo sends lender A and the borrower test BNB for gas", "Two plain transfers of test BNB. This is the only thing our server does in this run."),
    {
      key: "share",
      label: "Lender A passes some of its gas to lender B",
      work: async (run) => {
        const { lender, second } = capWalletsOf(run);
        return { hash: await shareGas(lender, second.account.address, SECOND_LENDER_GAS), said: "Only for this demo, so the server has two wallets to fund and not three." };
      },
    },
    {
      key: "tokens",
      label: "The wallets wrap their own test tokens",
      work: async (run) => {
        const { lender, second, borrower } = capWalletsOf(run);
        const pledges = wrapBnb(borrower, CAP_TERMS.collateral * 2n * WBNB_PER_UNIT).then(() => mintUsdc(borrower, BORROWER_USDC));
        const [hash] = await both(pledges, both(mintUsdc(lender, CAP_TERMS.principal), mintUsdc(second, CAP_TERMS.principal)));
        return { hash, said: "0.5 cUSDC for each lender, 0.0032 cWBNB and 0.02 cUSDC for the borrower. Wrapping is the last moment an amount is public, and a real lender would wrap more than one loan needs. From here on every amount is a ciphertext." };
      },
    },
    {
      key: "operators",
      label: "The wallets let the escrow move their tokens",
      work: async (run) => {
        const { lender, second, borrower } = capWalletsOf(run);
        const mine = allowEscrow(borrower, ADDR.cwbnb).then(() => allowEscrow(borrower, ADDR.cusdc));
        const [hash] = await both(mine, both(allowEscrow(lender, ADDR.cusdc), allowEscrow(second, ADDR.cusdc)));
        return { hash };
      },
    },
    {
      key: "feed",
      label: "Lender A creates a demo price feed",
      work: async (run) => {
        const { hash, feed } = await makeFeed(walletsOf(run).lender, CAP_TERMS.priceUsd);
        return { hash, patch: { feed }, said: `BNB stays at $${CAP_TERMS.priceUsd} for the whole run, so whatever happens next is not caused by the price.` };
      },
    },
  ],
  first: [
    openSub("id", CAP_TERMS.cap, "Lender A encrypts its terms, the cap included, and opens the agreement", "The chain sees that A lends to this borrower. It sees no amount, and not even whether there is a cap."),
    ...takeSubs("id", "Borrower reads the cap and accepts the exact terms hash"),
  ],
  calm: [
    request("lender", "Lender A asks: is this loan short?"),
    read("lender", false, (took) => `Covered. Read in ${took} s. The borrower owes less than the cap, and nothing was published.`),
  ],
  second: [
    openSub("otherId", NO_CAP, "Lender B encrypts its own terms and opens a second agreement", "Lender A can see that B lends to the same borrower. It cannot see how much."),
    ...takeSubs("otherId", "Borrower accepts lender B's terms"),
    totalSub(totalAfterBoth),
    hiddenSub,
  ],
  breach: [
    request("lender", "Lender A asks again: is this loan short?", "Neither the borrower nor lender B signs anything in this step."),
    read("lender", true, (took) => `Short. Read in ${took} s. The price did not move and A's collateral did not change, so A knows the cap is broken. It does not know by how much.`),
    publish("lender"),
    settle(
      "lender",
      "Zama's KMS signs the bit and the escrow starts a margin call",
      "MarginCall",
      (bit, took) => `Public bit = ${Number(bit)}, decrypted in ${took} s. More collateral would not help here: only repaying a lender ends this call.`,
      cureDeadline,
    ),
  ],
  cure: [
    {
      key: "repay",
      label: "This browser encrypts the repayment and the borrower pays lender B",
      work: async (run) => {
        const { borrower } = walletsOf(run);
        const said = "Nothing is sent to lender A, and A cannot see how much B received.";
        if ((await readOwed(borrower.account.address, ADDR.cusdc)) !== run.seen.total) return { said };
        return { hash: await repayLoan(borrower, run.otherId!, CAP_TERMS.repaidToB), said };
      },
    },
    totalSub(totalAfterRepay),
    request("borrower", "Borrower asks for a new check on A's loan"),
    read("borrower", false, (took) => `Covered again. Read in ${took} s.`),
    publish("borrower"),
    settle("borrower", "Zama's KMS signs the bit and A's margin call ends", "Active", (bit, took) => `Public bit = ${Number(bit)}, decrypted in ${took} s. A learned one bit per check, and no amount that B lent or received.`, noDeadline),
  ],
  finish: [...closeSubs("id", "lender A"), ...closeSubs("otherId", "lender B"), RETURN_GAS],
};

export const useCapRun = createRun("calpix.cap-run.v1", CAP_FLOW, CAP_PLANS);

import { Contract, Interface, parseEther } from "ethers";
import {
  CHECK,
  GAS,
  borrower,
  ctoken,
  cusdcAddr,
  cwbnbAddr,
  deployments,
  escrow,
  escrowAddr,
  fhe,
  lender,
  log,
  provider,
  send,
  status,
  userDecrypt,
  within,
} from "../lib.mjs";
import { sealed } from "./sealer.mjs";
import { TERMS } from "./terms.mjs";

const MIN_LENDER_BALANCE = parseEther("0.004");
const MIN_BORROWER_BALANCE = parseEther("0.003");
const RELAYER_WAIT_MS = 120_000;
const AUDITOR_SECONDS = 7 * 86400;
const SEIZE = 4;
const REQUEST_TTL = 3600;
const ZERO_ADDRESS = "0x0000000000000000000000000000000000000000";

const opened = new Interface(["event Opened(uint256 indexed id, address indexed lender, address indexed borrower, address collateralToken, address debtToken)"]);
const feeds = new Contract(deployments.DemoFeeds, ["function feedOf(address) view returns (address)"], provider);
const seconds = (ms) => (ms / 1000).toFixed(1);
const now = () => Math.floor(Date.now() / 1000);

let feedAddress = null;
async function feed() {
  if (!feedAddress) {
    const found = await feeds.feedOf(lender.address);
    if (found === ZERO_ADDRESS) throw new Error("the live lender has no demo price feed yet, run live-setup.mjs");
    feedAddress = found;
  }
  return new Contract(feedAddress, ["function set(int256)"], lender);
}

async function hashOf(label, txPromise) {
  return (await send(label, txPromise)).hash;
}

async function expectStatus(id, want) {
  const got = await status(id);
  if (got !== want) throw new Error(`the escrow says ${got}, expected ${want}`);
}

async function setPrice(usd) {
  return hashOf(`live price $${usd}`, (await feed()).set(usd * 10n ** 8n, GAS));
}

async function readBit(user, id) {
  const handle = await escrow(user).pendingResult(id);
  const t0 = Date.now();
  const [value] = await userDecrypt(user, [{ handle, contractAddress: escrowAddr }]);
  return { short: value !== 0n, took: seconds(Date.now() - t0) };
}

async function publicBit(handle) {
  const t0 = Date.now();
  const res = await within(fhe.publicDecrypt([handle]), RELAYER_WAIT_MS, "Zama relayer (public decryption)");
  if (!(handle in res.clearValues)) throw new Error("Zama's relayer returned no value for the published bit");
  return { bit: Boolean(res.clearValues[handle]), proof: res.decryptionProof, took: seconds(Date.now() - t0) };
}

async function settleBit(caller, id) {
  const { bit, proof, took } = await publicBit(await escrow(caller).pendingResult(id));
  const hash = await hashOf("live settle", escrow(caller).settle(id, bit, proof, GAS));
  return { bit, took, hash };
}

async function settleCloseBit(caller, id) {
  const [, handle] = await escrow(caller).closingOf(id);
  const { bit, proof, took } = await publicBit(handle);
  const hash = await hashOf("live settleClose", escrow(caller).settleClose(id, bit, proof, GAS));
  return { bit, took, hash };
}

async function handBack() {
  const collateral = await sealed("seizedBack");
  await send("live reset cWBNB", ctoken(cwbnbAddr, lender).confidentialTransfer(borrower.address, collateral.handles[0], collateral.proof, GAS));
  const loan = await sealed("loanBack");
  return hashOf("live reset cUSDC", ctoken(cusdcAddr, borrower).confidentialTransfer(lender.address, loan.handles[0], loan.proof, GAS));
}

async function feeBack() {
  const fee = await sealed("feeBack");
  return hashOf("live reset fee", ctoken(cusdcAddr, lender).confidentialTransfer(borrower.address, fee.handles[0], fee.proof, GAS));
}

async function repayAndClose(id) {
  const pay = await sealed("repay");
  await send("live repay", escrow(borrower).repay(id, pay.handles[0], pay.proof, GAS));
  await send("live close", escrow(borrower).requestCheck(id, CHECK.Close, GAS));
  const { bit } = await settleCloseBit(borrower, id);
  if (!bit) throw new Error("the escrow says the debt is not fully repaid");
  return feeBack();
}

async function settleLiveSeize(id) {
  const [kind, , publishedAt] = await escrow(lender).pendingOf(id);
  if (Number(kind) !== SEIZE || Number(publishedAt) === 0 || now() > Number(publishedAt) + REQUEST_TTL) return;
  try {
    await settleBit(lender, id);
  } catch (e) {
    log(`live cleanup: the pending seizure of #${id} could not be settled: ${e.shortMessage ?? e.message}`);
  }
}

async function closeUnfinished(id) {
  if (!id) return {};
  await settleLiveSeize(id);
  const st = await status(id);
  if (st === "Open") return { hash: await hashOf("live cancel", escrow(lender).cancel(id, GAS)) };
  if (st === "Liquidated") return { hash: await handBack() };
  if (st === "Closed") return {};
  return { hash: await repayAndClose(id) };
}

const ZERO_HANDLE = `0x${"0".repeat(64)}`;
const NEEDS = {
  borrowerCollateral: TERMS.collateral + TERMS.topUp,
  borrowerDebtToken: TERMS.fee * 2n,
  lenderDebtToken: TERMS.principal,
};
let tokens = { ok: true };

async function balanceOf(user, token) {
  const handle = await ctoken(token, user).confidentialBalanceOf(user.address);
  if (handle === ZERO_HANDLE) return 0n;
  const [value] = await userDecrypt(user, [{ handle, contractAddress: token }]);
  return value;
}

export async function auditTokens() {
  const [collateral, borrowerDebt, lenderDebt] = await Promise.all([balanceOf(borrower, cwbnbAddr), balanceOf(borrower, cusdcAddr), balanceOf(lender, cusdcAddr)]);
  const ok = collateral >= NEEDS.borrowerCollateral && borrowerDebt >= NEEDS.borrowerDebtToken && lenderDebt >= NEEDS.lenderDebtToken;
  tokens = { ok };
  log(`live token audit: borrower ${collateral} cWBNB units and ${borrowerDebt} cUSDC units, lender ${lenderDebt} cUSDC units, ${ok ? "enough" : "NOT enough"} for a run`);
  return ok;
}

const requestCall = (who, label, said) => ({
  key: "request",
  label,
  work: async ({ id }) => ({ hash: await hashOf("live requestCheck", escrow(who).requestCheck(id, CHECK.Call, GAS)), said }),
});

const readSealed = (who, name, expectShort, said) => ({
  key: "read",
  label: `${name} decrypts the answer privately`,
  work: async ({ id }) => {
    const { short, took } = await readBit(who, id);
    if (short !== expectShort) throw new Error(`the sealed answer was ${short ? "short" : "covered"}, the demo expected the opposite`);
    return { said: said(took) };
  },
});

const publish = (who, name) => ({
  key: "publish",
  label: `${name} publishes the answer`,
  work: async ({ id }) => ({
    hash: await hashOf("live publish", escrow(who).publish(id, GAS)),
    said: "From this transaction on, anyone may ask Zama's KMS to decrypt this one bit. Nothing else becomes public.",
  }),
});

const settle = (who, label, want, said, extra = async () => ({})) => ({
  key: "settle",
  label,
  work: async ({ id }) => {
    const { bit, took, hash } = await settleBit(who, id);
    await expectStatus(id, want);
    return { hash, said: said(bit, took), data: await extra(id) };
  },
});

export const plans = {
  start: () => [
    {
      key: "price",
      label: `Demo price feed is set to BNB = $${TERMS.openUsd}`,
      work: async () => ({ hash: await setPrice(TERMS.openUsd) }),
    },
    {
      key: "open",
      label: "Lender opens the agreement with six encrypted terms",
      work: async () => {
        const terms = await sealed("terms");
        const params = {
          borrower: borrower.address,
          auditor: deployments.demoAuditor,
          auditorUntil: now() + AUDITOR_SECONDS,
          collateralToken: cwbnbAddr,
          debtToken: cusdcAddr,
          priceFeed: (await feed()).target,
          cureWindow: TERMS.cureSeconds,
          term: 30 * 86400,
          maxPriceAge: 86400,
          penaltyBps: Number(TERMS.penaltyBps),
        };
        const receipt = await send("live open", escrow(lender).open(params, ...terms.handles, terms.proof, GAS));
        const event = receipt.logs.filter((l) => l.address.toLowerCase() === escrowAddr.toLowerCase()).map((l) => opened.parseLog(l)).find(Boolean);
        if (!event) throw new Error("the open transaction carried no Opened event");
        return {
          hash: receipt.hash,
          data: { id: Number(event.args.id) },
          said: "Principal, fee, three ratio lines and a borrowing cap went on chain as ciphertexts. The transaction shows who lends to whom and in which tokens, and no amount.",
        };
      },
    },
    {
      key: "accept",
      label: "Borrower accepts the exact terms hash",
      work: async ({ id }) => {
        const termsHash = await escrow(borrower).termsHashOf(id);
        const hash = await hashOf("live accept", escrow(borrower).accept(id, termsHash, GAS));
        return { hash, said: "The terms name a demo auditor whose key is public, so you can decrypt this agreement on this page at any step." };
      },
    },
  ],
  fund: () => [
    {
      key: "post",
      label: "Borrower posts collateral, amount encrypted",
      work: async ({ id }) => {
        const amount = await sealed("collateral");
        return { hash: await hashOf("live postCollateral", escrow(borrower).postCollateral(id, amount.handles[0], amount.proof, GAS)) };
      },
    },
    {
      key: "draw",
      label: "Borrower draws the loan",
      work: async ({ id }) => {
        const hash = await hashOf("live draw", escrow(borrower).draw(id, GAS));
        await expectStatus(id, "Active");
        return { hash, said: "The escrow compared collateral with the opening line under encryption, then paid out. The chain saw a draw, not how much." };
      },
    },
  ],
  check: () => [
    requestCall(lender, "Lender asks: is the loan below the call line?", "The answer now exists on chain only as a ciphertext that the two parties and the auditor may read."),
    readSealed(lender, "Lender", false, (took) => `Covered. Read in ${took} s through Zama's KMS. The lender publishes nothing, so the public status does not move and nobody else learns a check happened to pass.`),
  ],
  drop: () => [
    {
      key: "price",
      label: `Demo price feed drops to BNB = $${TERMS.dropUsd}`,
      work: async () => ({ hash: await setPrice(TERMS.dropUsd) }),
    },
    requestCall(lender, "Lender asks again: below the call line?"),
    readSealed(lender, "Lender", true, (took) => `Short. Read in ${took} s. So far only the lender knows.`),
    publish(lender, "Lender"),
    settle(
      lender,
      "Zama's KMS signs the bit and the escrow starts a margin call",
      "MarginCall",
      (bit, took) => `Public bit = ${Number(bit)}, decrypted in ${took} s. The borrower has ${TERMS.cureSeconds} seconds to top up. The ratio, the debt and the collateral are still sealed.`,
      async (id) => ({ cureDeadline: Number(await escrow(lender).cureDeadlineOf(id)) }),
    ),
  ],
  topup: () => [
    {
      key: "post",
      label: "Borrower adds collateral, amount encrypted",
      work: async ({ id }) => {
        const amount = await sealed("topUp");
        return {
          hash: await hashOf("live top-up", escrow(borrower).postCollateral(id, amount.handles[0], amount.proof, GAS)),
          said: "An observer cannot tell this top-up from a top-up of zero. Only a new check can clear the call.",
        };
      },
    },
    requestCall(borrower, "Borrower asks for a new check"),
    readSealed(borrower, "Borrower", false, (took) => `Covered again. Read in ${took} s.`),
    publish(borrower, "Borrower"),
    settle(
      borrower,
      "Zama's KMS signs the bit and the escrow ends the margin call",
      "Active",
      (bit, took) => `Public bit = ${Number(bit)}, decrypted in ${took} s. The loan is active again.`,
      async () => ({ cureDeadline: null }),
    ),
  ],
  lapse: () => [
    {
      key: "wait",
      label: `Borrower does nothing until the ${TERMS.cureSeconds}-second window closes`,
      work: async ({ cureDeadline }) => {
        const left = cureDeadline + 3 - now();
        if (left > 0) await new Promise((r) => setTimeout(r, left * 1000));
        return {};
      },
    },
    requestCall(lender, "Lender checks the call line once more"),
    readSealed(lender, "Lender", true, (took) => `Still short. Read in ${took} s.`),
    publish(lender, "Lender"),
    settle(lender, "Zama's KMS signs the bit and the loan becomes liquidatable", "Liquidatable", (bit, took) => `Public bit = ${Number(bit)}, decrypted in ${took} s. The window is over.`),
    {
      key: "liquidate",
      label: "Lender liquidates",
      work: async ({ id }) => ({
        hash: await hashOf("live liquidate", escrow(lender).liquidate(id, GAS)),
        said: "The escrow computed the seized amount and the refund under encryption and published one bit: is the loan still short right now?",
      }),
    },
    {
      key: "seize",
      label: "Zama's KMS confirms and the escrow splits the collateral",
      work: async ({ id }) => {
        const { took, hash } = await settleBit(lender, id);
        await expectStatus(id, "Liquidated");
        return { hash, said: `Confirmed in ${took} s. The lender received debt plus a 5% penalty in cWBNB and the borrower the rest. Both transfers carry encrypted amounts.`, data: { cureDeadline: null } };
      },
    },
    {
      key: "reset",
      label: "The two demo wallets hand the tokens back for the next visitor",
      work: async () => ({ hash: await handBack() }),
    },
  ],
  repay: () => [
    {
      key: "repay",
      label: "Borrower repays principal and fee, amount encrypted",
      work: async ({ id }) => {
        const amount = await sealed("repay");
        return { hash: await hashOf("live repay", escrow(borrower).repay(id, amount.handles[0], amount.proof, GAS)) };
      },
    },
    {
      key: "close",
      label: "Borrower asks the escrow to confirm the debt is zero",
      work: async ({ id }) => ({ hash: await hashOf("live close", escrow(borrower).requestCheck(id, CHECK.Close, GAS)) }),
    },
    {
      key: "settle",
      label: "Zama's KMS signs \"repaid\" and the escrow returns the collateral",
      work: async ({ id }) => {
        const { bit, took, hash } = await settleCloseBit(borrower, id);
        await expectStatus(id, "Closed");
        return { hash, said: `Public bit = ${Number(bit)}, decrypted in ${took} s. The loan is closed and the size of the loan was never published.` };
      },
    },
    {
      key: "reset",
      label: "The lender wallet hands the fee back for the next visitor",
      work: async () => ({ hash: await feeBack() }),
    },
  ],
  cleanup: () => [
    {
      key: "close",
      label: "The demo closes the unfinished agreement",
      work: async ({ id }) => closeUnfinished(id),
    },
  ],
};

export async function ready() {
  try {
    await feed();
    const [lent, borrowed] = await Promise.all([provider.getBalance(lender.address), provider.getBalance(borrower.address)]);
    if (!tokens.ok) {
      log("live run refused: a demo wallet is short of demo tokens");
      return { ok: false, reason: "The demo wallets need a refill of test tokens. The recorded runs on the Agreements page still decrypt without a wallet." };
    }
    if (lent < MIN_LENDER_BALANCE || borrowed < MIN_BORROWER_BALANCE) {
      log("live run refused: a demo wallet is low on test BNB");
      return { ok: false, reason: "The demo wallets are out of test BNB right now. The recorded runs on the Agreements page still decrypt without a wallet." };
    }
    return { ok: true };
  } catch (e) {
    log(`live run refused: ${e.shortMessage ?? e.message}`);
    return { ok: false, reason: "The live demo cannot reach BSC testnet right now. The recorded runs on the Agreements page still decrypt without a wallet." };
  }
}

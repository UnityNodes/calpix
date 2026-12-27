import { Contract } from "ethers";
import {
  CHECK,
  GAS,
  NO_CAP,
  auditor,
  borrower,
  acceptTerms,
  checkAndSettle,
  settlePending,
  settleSeize,
  ctoken,
  cwbnbAddr,
  deployments,
  encrypt,
  escrow,
  finish,
  lender,
  log,
  send,
  status,
  userDecrypt,
} from "./lib.mjs";

const PRINCIPAL = 10_000_000n;
const FEE = 100_000n;
const COLLATERAL = 30_000n;
const TOP_UP = 2_000n;
const CURE_SECONDS = 120;
const PENALTY_BPS = 500n;

const feed = new Contract(deployments.DemoPriceFeed, ["function set(int256)"], lender);
const setPrice = (usd) => send(`demo price → $${usd}`, feed.set(BigInt(usd) * 10n ** 8n, GAS));

async function expectStatus(id, want) {
  const got = await status(id);
  log(`status ${got}`);
  if (got !== want) throw new Error(`expected ${want}, got ${got}`);
}

async function cwbnbOf(user) {
  const [v] = await userDecrypt(user, [
    { handle: await ctoken(cwbnbAddr, user).confidentialBalanceOf(user.address), contractAddress: cwbnbAddr },
  ]);
  return v;
}

async function main() {
  const lenderBefore = (await ctoken(cwbnbAddr, lender).confidentialBalanceOf(lender.address)) === "0x" + "0".repeat(64) ? 0n : await cwbnbOf(lender);
  const borrowerBefore = await cwbnbOf(borrower);
  log(`cWBNB before: lender ${lenderBefore}, borrower ${borrowerBefore}`);

  await setPrice(600);
  const terms = await encrypt(lender, [PRINCIPAL, FEE, 17_400n, 15_300n, 14_300n, NO_CAP]);
  const params = {
    borrower: borrower.address,
    auditor: auditor.address,
    auditorUntil: Math.floor(Date.now() / 1000) + 7 * 86400,
    collateralToken: cwbnbAddr,
    debtToken: deployments.cUSDCMock,
    priceFeed: deployments.DemoPriceFeed,
    cureWindow: CURE_SECONDS,
    term: 30 * 86400,
    maxPriceAge: 86400,
    penaltyBps: Number(PENALTY_BPS),
  };
  await send("open (demo feed, 120 s cure)", escrow(lender).open(params, ...terms.handles, terms.proof, GAS));
  const id = await escrow(lender).agreementCount();
  log(`agreement #${id}: $10 loan against 0.03 cWBNB at $600 (178% of principal plus fee)`);
  await acceptTerms(id);
  const col = await encrypt(borrower, [COLLATERAL]);
  await send("postCollateral", escrow(borrower).postCollateral(id, col.handles[0], col.proof, GAS));
  await send("draw", escrow(borrower).draw(id, GAS));
  await expectStatus(id, "Active");

  log("ratio 178% at $600: a routine check stays between the parties");
  await checkAndSettle(lender, id, CHECK.Call);
  await expectStatus(id, "Active");

  await setPrice(500);
  log("ratio now below the call line; the borrower tries to dodge the call with a zero top-up");
  await send("requestCheck(Call), sealed", escrow(lender).requestCheck(id, CHECK.Call, GAS));
  const zero = await encrypt(borrower, [0n]);
  await send("borrower posts 0 cWBNB", escrow(borrower).postCollateral(id, zero.handles[0], zero.proof, GAS));
  await send("publish", escrow(lender).publish(id, GAS));
  await send("borrower posts 0 again", escrow(borrower).postCollateral(id, zero.handles[0], zero.proof, GAS));
  await settlePending(lender, id);
  await expectStatus(id, "MarginCall");
  log(`cure deadline ${new Date(Number(await escrow(lender).cureDeadlineOf(id)) * 1000).toISOString()}`);

  const top = await encrypt(borrower, [TOP_UP]);
  await send("top-up 0.002 cWBNB", escrow(borrower).postCollateral(id, top.handles[0], top.proof, GAS));
  log("ratio now 158% ≥ 153%");
  await checkAndSettle(borrower, id, CHECK.Call);
  await expectStatus(id, "Active");

  await setPrice(470);
  log("ratio now 148.9%: below call line 153%, above liquidation line 143%");
  await checkAndSettle(lender, id, CHECK.Call);
  await expectStatus(id, "MarginCall");
  const deadline = Number(await escrow(lender).cureDeadlineOf(id));
  const wait = Math.max(0, deadline - Math.floor(Date.now() / 1000) + 10);
  log(`borrower does not top up; waiting ${wait} s for the cure window to close`);
  await new Promise((r) => setTimeout(r, wait * 1000));
  await setPrice(470);
  await checkAndSettle(lender, id, CHECK.Call);
  await expectStatus(id, "Liquidatable");

  await send("liquidate", escrow(lender).liquidate(id, GAS));
  await settleSeize(lender, id);
  await expectStatus(id, "Liquidated");

  const total = COLLATERAL + TOP_UP;
  const seize = ((PRINCIPAL + FEE) * 10n ** 8n * (10_000n + PENALTY_BPS)) / (470n * 10n ** 8n * 10_000n);
  const refund = total - seize;
  const lenderAfter = await cwbnbOf(lender);
  const borrowerAfter = await cwbnbOf(borrower);
  log(`lender got ${lenderAfter - lenderBefore} (expected ${seize}); borrower net ${borrowerAfter - borrowerBefore} (expected ${refund - total})`);
  const ok = lenderAfter - lenderBefore === seize && borrowerAfter - borrowerBefore === refund - total;
  log(ok ? "LIQUIDATION E2E OK" : "LIQUIDATION E2E MISMATCH");
  if (!ok) process.exitCode = 1;
}

await main();
finish();

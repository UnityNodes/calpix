import { Contract, parseEther } from "ethers";
import {
  CHECK,
  GAS,
  NO_CAP,
  acceptTerms,
  auditor as secondLender,
  borrower,
  checkAndSettle,
  ctoken,
  cusdcAddr,
  cwbnbAddr,
  deployments,
  encrypt,
  erc20,
  escrow,
  finish,
  escrowAddr,
  lender,
  log,
  provider,
  send,
  status,
  userDecrypt,
} from "./lib.mjs";

const LOAN = 5_000_000n;
const SMALL_LOAN = 1_000_000n;
const CAP = 8_000_000n;
const REPAID_ELSEWHERE = 3_000_000n;
const COLLATERAL = 20_000n;
const SMALL_COLLATERAL = 5_000n;
const BORROWER_NEEDS = 2n * COLLATERAL + SMALL_COLLATERAL;
const GAS_FLOAT = parseEther("0.004");
const ZERO = "0x" + "0".repeat(64);

const feed = new Contract(deployments.DemoPriceFeed, ["function set(int256)"], lender);

async function sealedBalance(token, user) {
  const handle = await ctoken(token, user).confidentialBalanceOf(user.address);
  if (handle === ZERO) return 0n;
  const [v] = await userDecrypt(user, [{ handle, contractAddress: token }]);
  return v;
}

async function prepare() {
  const until = Math.floor(Date.now() / 1000) + 30 * 86400;
  await send("demo price → $600", feed.set(600n * 10n ** 8n, GAS));
  if ((await provider.getBalance(secondLender.address)) < GAS_FLOAT / 2n) {
    await send("gas for the second lender", lender.sendTransaction({ to: secondLender.address, value: GAS_FLOAT, ...GAS }));
  }
  const held = await sealedBalance(cwbnbAddr, borrower);
  if (held < BORROWER_NEEDS) {
    const gift = await encrypt(lender, [BORROWER_NEEDS - held], cwbnbAddr);
    await send("test cWBNB to the borrower", ctoken(cwbnbAddr, lender).confidentialTransfer(borrower.address, gift.handles[0], gift.proof, GAS));
  }
  await send("second lender mint USDCMock", erc20(deployments.USDCMock, secondLender).mint(secondLender.address, LOAN, GAS));
  await send("second lender approve", erc20(deployments.USDCMock, secondLender).approve(cusdcAddr, LOAN, GAS));
  await send("second lender wrap → cUSDC", ctoken(cusdcAddr, secondLender).wrap(secondLender.address, LOAN, GAS));
  for (const [who, wallet, token] of [
    ["lender cUSDC", lender, cusdcAddr],
    ["second lender cUSDC", secondLender, cusdcAddr],
    ["borrower cUSDC", borrower, cusdcAddr],
    ["borrower cWBNB", borrower, cwbnbAddr],
  ]) {
    await send(`operator ${who}`, ctoken(token, wallet).setOperator(escrowAddr, until, GAS));
  }
}

async function openLoan(label, from, principal, cap, collateral) {
  const terms = await encrypt(from, [principal, 0n, 17_400n, 15_300n, 14_300n, cap]);
  const params = {
    borrower: borrower.address,
    auditor: "0x0000000000000000000000000000000000000000",
    auditorUntil: 0,
    collateralToken: cwbnbAddr,
    debtToken: cusdcAddr,
    priceFeed: deployments.DemoPriceFeed,
    cureWindow: 3600,
    term: 30 * 86400,
    maxPriceAge: 86400,
    penaltyBps: 500,
  };
  await send(`open ${label}`, escrow(from).open(params, ...terms.handles, terms.proof, GAS));
  const id = await escrow(from).agreementCount();
  await acceptTerms(id);
  const col = await encrypt(borrower, [collateral]);
  await send("postCollateral", escrow(borrower).postCollateral(id, col.handles[0], col.proof, GAS));
  await send("draw", escrow(borrower).draw(id, GAS));
  const [debt] = await userDecrypt(borrower, [{ handle: await escrow(borrower).debtOf(id), contractAddress: escrowAddr }]);
  log(`agreement #${id} (${label}): borrower sees debt ${debt}, status ${await status(id)}`);
  return { id, debt };
}

async function totalOwed() {
  const handle = await escrow(borrower).owedOf(borrower.address, cusdcAddr);
  if (handle === ZERO) return 0n;
  const [total] = await userDecrypt(borrower, [{ handle, contractAddress: escrowAddr }]);
  return total;
}

async function lenderCannotReadTotal(who) {
  const handle = await escrow(who).owedOf(borrower.address, cusdcAddr);
  try {
    await userDecrypt(who, [{ handle, contractAddress: escrowAddr }]);
    return false;
  } catch {
    return true;
  }
}

async function repayAndClose(id, amount) {
  if (amount > 0n) {
    const pay = await encrypt(borrower, [amount]);
    await send(`repay #${id}`, escrow(borrower).repay(id, pay.handles[0], pay.proof, GAS));
  }
  await checkAndSettle(borrower, id, CHECK.Close);
  return status(id);
}

async function main() {
  await prepare();
  const start = await totalOwed();
  log(`borrower's total before the run: ${start}`);

  const capped = await openLoan("lender A, total cap $8", lender, LOAN, CAP, COLLATERAL);
  const calm = await checkAndSettle(lender, capped.id, CHECK.Call);
  log(`lender A's first check says short = ${calm}, status ${await status(capped.id)}`);

  const other = await openLoan("lender B, no cap", secondLender, LOAN, NO_CAP, COLLATERAL);
  const total = await totalOwed();
  log(`borrower sees total borrowing ${total}; lender A cannot read it: ${await lenderCannotReadTotal(lender)}; lender B cannot: ${await lenderCannotReadTotal(secondLender)}`);

  const breached = await checkAndSettle(lender, capped.id, CHECK.Call);
  const afterBreach = await status(capped.id);
  log(`lender A's check after the second loan says short = ${breached}, status ${afterBreach}`);

  const refused = await openLoan("lender A again, total cap $8", lender, SMALL_LOAN, CAP, SMALL_COLLATERAL);
  log(`a third loan under the same cap paid ${refused.debt}`);

  const pay = await encrypt(borrower, [REPAID_ELSEWHERE]);
  await send("repay $3 to lender B", escrow(borrower).repay(other.id, pay.handles[0], pay.proof, GAS));
  const cured = await checkAndSettle(borrower, capped.id, CHECK.Call);
  const afterCure = await status(capped.id);
  log(`check after repaying lender B says short = ${cured}, status ${afterCure}; total now ${await totalOwed()}`);

  const closedA = await repayAndClose(capped.id, LOAN);
  const closedB = await repayAndClose(other.id, LOAN - REPAID_ELSEWHERE);
  const closedC = await repayAndClose(refused.id, 0n);
  const end = await totalOwed();
  log(`closed: #${capped.id} ${closedA}, #${other.id} ${closedB}, #${refused.id} ${closedC}; total at the end ${end}`);

  const ok =
    capped.debt === LOAN &&
    calm === false &&
    other.debt === LOAN &&
    total === start + 2n * LOAN &&
    breached === true &&
    afterBreach === "MarginCall" &&
    refused.debt === 0n &&
    cured === false &&
    afterCure === "Active" &&
    closedA === "Closed" &&
    closedB === "Closed" &&
    closedC === "Closed" &&
    end === start;
  log(ok ? "COVENANT E2E OK" : "COVENANT E2E MISMATCH");
  if (!ok) process.exitCode = 1;
}

await main();
finish();

import { Contract, parseEther } from "ethers";
import {
  CHECK,
  GAS,
  NO_CAP,
  auditor,
  borrower,
  acceptTerms,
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
  feedAbi,
  lender,
  log,
  provider,
  send,
  status,
  userDecrypt,
} from "./lib.mjs";

const PRINCIPAL = 5_000_000n;
const FEE = 50_000n;
const COLLATERAL_WEI = parseEther("0.03");
const COLLATERAL_UNITS = 30_000n;

const ZERO = "0x" + "0".repeat(64);

async function cwbnbOf(user) {
  const handle = await ctoken(cwbnbAddr, user).confidentialBalanceOf(user.address);
  if (handle === ZERO) return 0n;
  const [v] = await userDecrypt(user, [{ handle, contractAddress: cwbnbAddr }]);
  return v;
}

async function prepare() {
  const until = Math.floor(Date.now() / 1000) + 30 * 86400;
  await send("lender mint USDCMock", erc20(deployments.USDCMock, lender).mint(lender.address, PRINCIPAL * 2n, GAS));
  await send("lender approve", erc20(deployments.USDCMock, lender).approve(cusdcAddr, PRINCIPAL * 2n, GAS));
  await send("lender wrap → cUSDCMock", ctoken(cusdcAddr, lender).wrap(lender.address, PRINCIPAL * 2n, GAS));
  await send("lender operator cUSDC", ctoken(cusdcAddr, lender).setOperator(escrowAddr, until, GAS));
  if ((await cwbnbOf(borrower)) < COLLATERAL_UNITS) {
    await send("borrower deposit WBNB", erc20(deployments.WBNB, borrower).deposit({ value: COLLATERAL_WEI, ...GAS }));
    await send("borrower approve", erc20(deployments.WBNB, borrower).approve(cwbnbAddr, COLLATERAL_WEI, GAS));
    await send("borrower wrap → cWBNB", ctoken(cwbnbAddr, borrower).wrap(borrower.address, COLLATERAL_WEI, GAS));
  }
  await send("borrower operator cWBNB", ctoken(cwbnbAddr, borrower).setOperator(escrowAddr, until, GAS));
  await send("borrower operator cUSDC", ctoken(cusdcAddr, borrower).setOperator(escrowAddr, until, GAS));
}

async function main() {
  const [, answer] = await new Contract(deployments.priceFeedBNBUSD, feedAbi, provider).latestRoundData();
  log(`BNB/USD ${Number(answer) / 1e8}; collateral 0.03 BNB ≈ $${(Number(answer) / 1e8 * 0.03).toFixed(2)}, loan $5, initial ratio 174%`);

  await prepare();

  const before = await cwbnbOf(borrower);
  log(`borrower cWBNB before: ${before} units`);

  const terms = await encrypt(lender, [PRINCIPAL, FEE, 17_400n, 15_300n, 14_300n, NO_CAP]);
  const params = {
    borrower: borrower.address,
    auditor: auditor.address,
    auditorUntil: Math.floor(Date.now() / 1000) + 7 * 86400,
    collateralToken: cwbnbAddr,
    debtToken: cusdcAddr,
    priceFeed: deployments.priceFeedBNBUSD,
    cureWindow: 12 * 3600,
    term: 30 * 86400,
    maxPriceAge: 3600,
    penaltyBps: 500,
  };
  await send("open (encrypted terms)", escrow(lender).open(params, ...terms.handles, terms.proof, GAS));
  const id = await escrow(lender).agreementCount();
  log(`agreement #${id} status ${await status(id)}`);

  await acceptTerms(id);
  const col = await encrypt(borrower, [COLLATERAL_UNITS]);
  await send("postCollateral (encrypted)", escrow(borrower).postCollateral(id, col.handles[0], col.proof, GAS));
  await send("draw", escrow(borrower).draw(id, GAS));
  log(`status ${await status(id)}`);

  const [collateral, debt, cusdc] = await userDecrypt(borrower, [
    { handle: await escrow(borrower).collateralOf(id), contractAddress: escrowAddr },
    { handle: await escrow(borrower).debtOf(id), contractAddress: escrowAddr },
    { handle: await ctoken(cusdcAddr, borrower).confidentialBalanceOf(borrower.address), contractAddress: cusdcAddr },
  ]);
  log(`borrower sees: collateral ${collateral} units, debt ${debt}, cUSDC balance ${cusdc}`);
  const [auditDebt] = await userDecrypt(auditor, [{ handle: await escrow(auditor).debtOf(id), contractAddress: escrowAddr }]);
  log(`auditor sees: debt ${auditDebt}`);

  await checkAndSettle(lender, id, CHECK.Call);
  log(`status after call check ${await status(id)}`);

  const pay = await encrypt(borrower, [PRINCIPAL + FEE]);
  await send("repay (encrypted)", escrow(borrower).repay(id, pay.handles[0], pay.proof, GAS));
  await checkAndSettle(borrower, id, CHECK.Close);
  log(`status after close ${await status(id)}`);

  const after = await cwbnbOf(borrower);
  log(`borrower cWBNB after: ${after} units (before ${before})`);

  const ok = collateral === COLLATERAL_UNITS && debt === PRINCIPAL + FEE && auditDebt === PRINCIPAL + FEE && after === before;
  log(ok && (await status(id)) === "Closed" ? "E2E OK" : "E2E MISMATCH");
  if (!ok) process.exitCode = 1;
}

await main();
finish();

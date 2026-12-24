import { execFileSync } from "node:child_process";
import { Contract } from "ethers";
import { acceptTerms, auditor, borrower, cwbnbAddr, deployments, encrypt, escrow, escrowAddr, finish, GAS, lender, log, NO_CAP, send, status, userDecrypt } from "./lib.mjs";

const CURE_SECONDS = 120;
const feed = new Contract(deployments.DemoPriceFeed, ["function set(int256)"], lender);
const setPrice = (usd) => send(`demo price → $${usd}`, feed.set(BigInt(usd) * 10n ** 8n, GAS));

function keeper(id) {
  log(`--- keeper round for #${id} ---`);
  const out = execFileSync("node", [new URL("./keeper.mjs", import.meta.url).pathname, "--once", "--every", "0", "--id", String(id)], {
    env: process.env,
    encoding: "utf8",
    timeout: 600_000,
  });
  process.stdout.write(out.replace(/^/gm, "    keeper | "));
}

async function expect(id, want) {
  const got = await status(id);
  log(`status ${got}`);
  if (got !== want) throw new Error(`expected ${want}, got ${got}`);
}

await setPrice(600);
const terms = await encrypt(lender, [10_000_000n, 100_000n, 17_400n, 15_300n, 14_300n, NO_CAP]);
await send(
  "open (demo feed, 120 s cure)",
  escrow(lender).open(
    {
      borrower: borrower.address,
      auditor: auditor.address,
      auditorUntil: Math.floor(Date.now() / 1000) + 7 * 86400,
      collateralToken: cwbnbAddr,
      debtToken: deployments.cUSDCMock,
      priceFeed: deployments.DemoPriceFeed,
      cureWindow: CURE_SECONDS,
      term: 30 * 86400,
      maxPriceAge: 86400,
      penaltyBps: 500,
    },
    ...terms.handles,
    terms.proof,
    GAS,
  ),
);
const id = await escrow(lender).agreementCount();
log(`agreement #${id}: $10 against 0.03 cWBNB; from here on nobody presses a button, the keeper acts for the lender`);
await acceptTerms(id);
const col = await encrypt(borrower, [30_000n]);
await send("postCollateral", escrow(borrower).postCollateral(id, col.handles[0], col.proof, GAS));
await send("draw", escrow(borrower).draw(id, GAS));
await expect(id, "Active");
const [drawn] = await userDecrypt(borrower, [{ handle: await escrow(borrower).debtOf(id), contractAddress: escrowAddr }]);
if (drawn === 0n) throw new Error("the draw paid nothing: the borrower lacks collateral or the lender lacks cUSDC, fund the test wallets");
log(`debt after the draw, read by the borrower: ${drawn}`);

keeper(id);
await expect(id, "Active");

await setPrice(470);
keeper(id);
await expect(id, "MarginCall");

const deadline = Number(await escrow(lender).cureDeadlineOf(id));
const wait = Math.max(0, deadline - Math.floor(Date.now() / 1000) + 10);
log(`borrower does not top up; waiting ${wait} s for the cure window`);
await new Promise((r) => setTimeout(r, wait * 1000));
await setPrice(470);
keeper(id);
await expect(id, "Liquidatable");

keeper(id);
await expect(id, "Liquidated");
log("KEEPER E2E OK");
finish();

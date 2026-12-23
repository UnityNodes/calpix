import { chmodSync, existsSync, readFileSync, writeFileSync } from "node:fs";
import { Contract, Wallet, formatEther, parseEther } from "ethers";
import { GAS, ctoken, cusdcAddr, cwbnbAddr, deployments, erc20, escrowAddr, lender as funder, log, provider, send } from "./lib.mjs";

const ENV_FILE = new URL("../.env.live", import.meta.url).pathname;
const LENDER_GAS = parseEther(process.env.LIVE_LENDER_GAS ?? "0.035");
const BORROWER_GAS = parseEther(process.env.LIVE_BORROWER_GAS ?? "0.02");
const COLLATERAL = parseEther("0.04");
const LENDER_USDC = 1_000_000_000n;
const BORROWER_USDC = 20_000_000n;
const OPERATOR_UNTIL = Math.floor(Date.UTC(2027, 5, 1) / 1000);
const OPEN_PRICE = 600n * 10n ** 8n;
const ZERO_ADDRESS = "0x0000000000000000000000000000000000000000";

function liveKeys() {
  if (!existsSync(ENV_FILE)) {
    const lines = [`LENDER_PRIVATE_KEY=${Wallet.createRandom().privateKey}`, `BORROWER_PRIVATE_KEY=${Wallet.createRandom().privateKey}`];
    writeFileSync(ENV_FILE, `${lines.join("\n")}\n`, { mode: 0o600 });
    chmodSync(ENV_FILE, 0o600);
    log(`wrote two new testnet keys to ${ENV_FILE}`);
  }
  const env = Object.fromEntries(
    readFileSync(ENV_FILE, "utf8")
      .split("\n")
      .filter((l) => l.includes("="))
      .map((l) => [l.slice(0, l.indexOf("=")), l.slice(l.indexOf("=") + 1).trim()]),
  );
  return { lender: new Wallet(env.LENDER_PRIVATE_KEY, provider), borrower: new Wallet(env.BORROWER_PRIVATE_KEY, provider) };
}

async function topUp(to, target, name) {
  const have = await provider.getBalance(to);
  if (have >= target) return log(`${name} already holds ${formatEther(have)} BNB`);
  await send(`fund ${name}`, funder.sendTransaction({ to, value: target - have, ...GAS }));
}

async function wrapUsdc(user, amount, name) {
  await send(`${name} mint USDCMock`, erc20(deployments.USDCMock, user).mint(user.address, amount, GAS));
  await send(`${name} approve`, erc20(deployments.USDCMock, user).approve(cusdcAddr, amount, GAS));
  await send(`${name} wrap cUSDC`, ctoken(cusdcAddr, user).wrap(user.address, amount, GAS));
}

const { lender, borrower } = liveKeys();
log(`live lender ${lender.address}, live borrower ${borrower.address}, funded by ${funder.address}`);

const feeds = new Contract(deployments.DemoFeeds, ["function feedOf(address) view returns (address)", "function create(int256) returns (address)"], lender);
const prepared = (await feeds.feedOf(lender.address)) !== ZERO_ADDRESS;

await topUp(lender.address, LENDER_GAS, "live lender");
await topUp(borrower.address, prepared ? BORROWER_GAS : BORROWER_GAS + COLLATERAL, "live borrower");

if (prepared) {
  log("tokens, operators and the price feed are already in place; only gas was topped up");
} else {
  await wrapUsdc(lender, LENDER_USDC, "lender");
  await send("lender operator cUSDC", ctoken(cusdcAddr, lender).setOperator(escrowAddr, OPERATOR_UNTIL, GAS));
  await wrapUsdc(borrower, BORROWER_USDC, "borrower");
  await send("borrower deposit WBNB", erc20(deployments.WBNB, borrower).deposit({ value: COLLATERAL, ...GAS }));
  await send("borrower approve WBNB", erc20(deployments.WBNB, borrower).approve(cwbnbAddr, COLLATERAL, GAS));
  await send("borrower wrap cWBNB", ctoken(cwbnbAddr, borrower).wrap(borrower.address, COLLATERAL, GAS));
  await send("borrower operator cWBNB", ctoken(cwbnbAddr, borrower).setOperator(escrowAddr, OPERATOR_UNTIL, GAS));
  await send("borrower operator cUSDC", ctoken(cusdcAddr, borrower).setOperator(escrowAddr, OPERATOR_UNTIL, GAS));
  await send("lender creates its demo price feed", feeds.create(OPEN_PRICE, GAS));
}

log(`balances: lender ${formatEther(await provider.getBalance(lender.address))} BNB, borrower ${formatEther(await provider.getBalance(borrower.address))} BNB, funder ${formatEther(await provider.getBalance(funder.address))} BNB`);

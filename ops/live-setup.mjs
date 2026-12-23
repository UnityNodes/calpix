import { chmodSync, existsSync, readFileSync, writeFileSync } from "node:fs";
import { Wallet, formatEther, parseEther } from "ethers";
import { GAS, lender as funder, log, provider, send } from "./lib.mjs";

const ENV_FILE = new URL("../.env.live", import.meta.url).pathname;
const LENDER_GAS = parseEther(process.env.LIVE_LENDER_GAS ?? "0.15");
const BORROWER_GAS = parseEther(process.env.LIVE_BORROWER_GAS ?? "0.15");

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

const { lender, borrower } = liveKeys();
log(`gas wallets ${lender.address} and ${borrower.address}, funded by ${funder.address}`);

await topUp(lender.address, LENDER_GAS, "first gas wallet");
await topUp(borrower.address, BORROWER_GAS, "second gas wallet");

log(`balances: first ${formatEther(await provider.getBalance(lender.address))} BNB, second ${formatEther(await provider.getBalance(borrower.address))} BNB, funder ${formatEther(await provider.getBalance(funder.address))} BNB`);

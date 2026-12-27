import { formatEther, getAddress, isAddress, parseEther } from "ethers";
import { GAS, borrower, lender, log, provider, send } from "../lib.mjs";
import { oneAtATime } from "./lock.mjs";

const GRANT = { lender: parseEther("0.002"), borrower: parseEther("0.0054") };
const MIN_POOL_BALANCE = parseEther("0.008");
const LOW_POOL_BALANCE = parseEther("0.03");
const OUT_OF_FUNDS = "The demo is out of test BNB right now. The recorded runs on the Agreements page still decrypt without a wallet.";

export const pool = [lender.address, borrower.address];

async function unused(address) {
  const [nonce, balance] = await Promise.all([provider.getTransactionCount(address), provider.getBalance(address)]);
  return nonce === 0 && balance === 0n;
}

export async function funded() {
  const [lent, borrowed] = await Promise.all([provider.getBalance(lender.address), provider.getBalance(borrower.address)]);
  if (lent >= MIN_POOL_BALANCE && borrowed >= MIN_POOL_BALANCE) return true;
  log(`live grants closed: the pool holds ${formatEther(lent)} and ${formatEther(borrowed)} BNB`);
  return false;
}

export async function runningLow() {
  const balances = await Promise.all(pool.map((address) => provider.getBalance(address)));
  return balances.some((balance) => balance < LOW_POOL_BALANCE);
}

export function parseGrant(lenderInput, borrowerInput) {
  if (!isAddress(lenderInput) || !isAddress(borrowerInput)) return null;
  const to = { lender: getAddress(lenderInput), borrower: getAddress(borrowerInput) };
  return to.lender === to.borrower ? null : to;
}

export function grant(to) {
  return oneAtATime(async () => {
    const [fresh, lent, borrowed] = await Promise.all([
      Promise.all([unused(to.lender), unused(to.borrower)]),
      provider.getBalance(lender.address),
      provider.getBalance(borrower.address),
    ]);
    if (!fresh.every(Boolean)) return { hashes: [], status: 409, error: "These demo wallets were already funded. Start over to make new ones." };
    if (lent < MIN_POOL_BALANCE || borrowed < MIN_POOL_BALANCE) return { hashes: [], status: 503, error: OUT_OF_FUNDS };
    const [small, large] = lent >= borrowed ? [borrower, lender] : [lender, borrower];
    const results = await Promise.allSettled([
      send("grant gas to a visitor's lender", small.sendTransaction({ to: to.lender, value: GRANT.lender, ...GAS })),
      send("grant gas to a visitor's borrower", large.sendTransaction({ to: to.borrower, value: GRANT.borrower, ...GAS })),
    ]);
    const hashes = results.filter((r) => r.status === "fulfilled").map((r) => r.value.hash);
    const failed = results.find((r) => r.status === "rejected");
    if (failed) log(`live grant transfer failed: ${failed.reason?.message}`);
    if (hashes.length < results.length) {
      return { hashes, status: 502, error: hashes.length ? "Only one of the two wallets got its test BNB. Start over with new wallets." : "The demo could not send the test BNB just now. Try again." };
    }
    return { hashes, status: 200, returnTo: { lender: small.address, borrower: large.address } };
  });
}

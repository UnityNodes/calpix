import { GAS, auditor, borrower, deployments, escrow, lender, log, send } from "./lib.mjs";

const UNTIL = Math.floor(Date.UTC(2027, 2, 1) / 1000);
const demo = deployments.demoAuditor;
const ids = process.argv.slice(2).map(BigInt);
const wallets = [lender, borrower, auditor].filter(Boolean);
const signerFor = (address) => {
  const wallet = wallets.find((w) => w.address.toLowerCase() === address.toLowerCase());
  if (!wallet) throw new Error(`no key in the environment for ${address}`);
  return wallet;
};

for (const id of ids) {
  const current = await escrow(lender).auditorOf(id);
  if (current.account.toLowerCase() === demo.toLowerCase() && Number(current.until) >= UNTIL) {
    log(`#${id}: demo auditor already in place`);
    continue;
  }
  const terms = await escrow(lender).termsOf(id);
  await send(`#${id}: lender proposes the demo auditor until 2027-03-01`, escrow(signerFor(terms.lender)).proposeAuditor(id, demo, UNTIL, GAS));
  await send(`#${id}: borrower accepts`, escrow(signerFor(terms.borrower)).acceptAuditor(id, demo, UNTIL, GAS));
  const now = await escrow(lender).auditorOf(id);
  log(`#${id}: auditor ${now.account} until ${new Date(Number(now.until) * 1000).toISOString().slice(0, 10)}`);
}

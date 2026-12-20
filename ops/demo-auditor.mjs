import { GAS, borrower, deployments, escrow, lender, log, send } from "./lib.mjs";

const UNTIL = Math.floor(Date.UTC(2027, 2, 1) / 1000);
const demo = deployments.demoAuditor;
const ids = process.argv.slice(2).map(BigInt);

for (const id of ids) {
  const current = await escrow(lender).auditorOf(id);
  if (current.account.toLowerCase() === demo.toLowerCase() && Number(current.until) >= UNTIL) {
    log(`#${id}: demo auditor already in place`);
    continue;
  }
  await send(`#${id}: lender proposes the demo auditor until 2027-03-01`, escrow(lender).proposeAuditor(id, demo, UNTIL, GAS));
  await send(`#${id}: borrower accepts`, escrow(borrower).acceptAuditor(id, demo, UNTIL, GAS));
  const now = await escrow(lender).auditorOf(id);
  log(`#${id}: auditor ${now.account} until ${new Date(Number(now.until) * 1000).toISOString().slice(0, 10)}`);
}

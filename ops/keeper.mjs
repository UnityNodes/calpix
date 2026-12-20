import { CHECK, escrow, lender, log, send, settlePending, checkAndSettle, status, GAS } from "./lib.mjs";

const REQUEST_TTL = 3600;
const args = process.argv.slice(2);
const flag = (name, fallback) => {
  const i = args.indexOf(name);
  return i === -1 ? fallback : args[i + 1];
};
const once = args.includes("--once");
const POLL_SECONDS = Number(flag("--poll", 60));
const CHECK_EVERY_SECONDS = Number(flag("--every", 600));
const only = flag("--id", null);

const me = lender;
const lastCheck = new Map();
const now = () => Math.floor(Date.now() / 1000);

async function myAgreements() {
  if (only) return [BigInt(only)];
  const count = Number(await escrow(me).agreementCount());
  const ids = [];
  for (let id = 1; id <= count; id++) {
    const terms = await escrow(me).termsOf(id);
    if (terms.lender.toLowerCase() === me.address.toLowerCase()) ids.push(BigInt(id));
  }
  return ids;
}

function due(id) {
  return now() - (lastCheck.get(id) ?? 0) >= CHECK_EVERY_SECONDS;
}

async function settleIfPublished(id) {
  const [kind, , publishedAt] = await escrow(me).pendingOf(id);
  if (Number(kind) === 0 || Number(publishedAt) === 0) return false;
  if (now() > Number(publishedAt) + REQUEST_TTL) return false;
  log(`#${id}: a published answer is waiting, settling it`);
  await settlePending(me, id);
  return true;
}

async function tend(id) {
  if (await settleIfPublished(id)) return;
  const st = await status(id);
  if (st === "Active") {
    if (!due(id)) return;
    lastCheck.set(id, now());
    log(`#${id}: Active, routine sealed check`);
    await checkAndSettle(me, id, CHECK.Call);
  } else if (st === "MarginCall") {
    const deadline = Number(await escrow(me).cureDeadlineOf(id));
    if (now() >= deadline) {
      log(`#${id}: cure window closed, checking again`);
      await checkAndSettle(me, id, CHECK.Call);
    } else if (due(id)) {
      lastCheck.set(id, now());
      log(`#${id}: MarginCall, ${deadline - now()} s left to cure, checking the liquidation line`);
      await checkAndSettle(me, id, CHECK.Liquidation);
    }
  } else if (st === "Liquidatable") {
    log(`#${id}: Liquidatable, liquidating`);
    await send("liquidate", escrow(me).liquidate(id, GAS));
    await settlePending(me, id);
  } else {
    return;
  }
  log(`#${id}: status ${await status(id)}`);
}

async function round() {
  const ids = await myAgreements();
  log(`${ids.length} agreement(s) of this lender`);
  for (const id of ids) {
    try {
      await tend(id);
    } catch (e) {
      log(`#${id}: ${e.shortMessage ?? e.message}`);
    }
  }
  return ids.length;
}

log(`keeper for lender ${me.address}, every ${CHECK_EVERY_SECONDS} s per agreement${only ? `, agreement #${only} only` : ""}`);
if (once) {
  await round();
} else {
  for (;;) {
    await round();
    await new Promise((r) => setTimeout(r, POLL_SECONDS * 1000));
  }
}

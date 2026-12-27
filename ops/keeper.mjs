import { renameSync, writeFileSync } from "node:fs";
import { formatEther, parseEther } from "ethers";
import { CHECK, checkAndSettle, escrow, finish, GAS, lender, log, provider, send, settlePending, settleSeize, status } from "./lib.mjs";
import { alert } from "./alert.mjs";

const REQUEST_TTL = 3600;
const CHECKS_KEPT_FOR_ENFORCEMENT = 2;
const ENFORCEMENT_RETRY_SECONDS = 180;
const LOW_BALANCE = parseEther(process.env.KEEPER_MIN_BALANCE ?? "0.02");

const args = process.argv.slice(2);
const flag = (name, fallback) => {
  const i = args.indexOf(name);
  return i === -1 ? fallback : args[i + 1];
};
const seconds = (name, fallback) => {
  const value = Number(flag(name, fallback));
  if (!Number.isFinite(value) || value < 0) throw new Error(`${name} needs a number of seconds`);
  return value;
};
const once = args.includes("--once");
const POLL_SECONDS = seconds("--poll", 60);
const CHECK_EVERY_SECONDS = seconds("--every", 900);
const only = flag("--id", null);

const me = lender;
const mine = new Set();
let scannedTo = 0;
const lastRoutine = new Map();
const lastEnforcement = new Map();
const now = () => Math.floor(Date.now() / 1000);

async function myAgreements() {
  if (only) return [BigInt(only)];
  const count = Number(await escrow(me).agreementCount());
  for (let id = scannedTo + 1; id <= count; id++) {
    const terms = await escrow(me).termsOf(id);
    if (terms.lender.toLowerCase() === me.address.toLowerCase()) mine.add(BigInt(id));
    scannedTo = id;
  }
  return [...mine];
}

const elapsed = (map, id, gap) => now() - (map.get(id) ?? 0) >= gap;

async function checksLeft(id) {
  const [left] = await escrow(me).checksLeft(id, me.address);
  return Number(left);
}

async function settleIfPublished(id) {
  const [seizingAt] = await escrow(me).seizingOf(id);
  if (Number(seizingAt) !== 0 && now() <= Number(seizingAt) + REQUEST_TTL) {
    log(`#${id}: a seizure is waiting for its answer, settling it`);
    await settleSeize(me, id);
    return true;
  }
  const [kind, requestedAt, publishedAt] = await escrow(me).pendingOf(id, me.address);
  if (Number(kind) === 0 || Number(publishedAt) === 0) return false;
  if (now() > Number(requestedAt) + REQUEST_TTL) return false;
  log(`#${id}: a published answer is waiting, settling it`);
  try {
    await settlePending(me, id);
  } catch (e) {
    if (e.revert?.name !== "Superseded") throw e;
    log(`#${id}: a newer answer was settled first, moving on`);
    return false;
  }
  return true;
}

async function routineCheck(id, kind, note) {
  if (!elapsed(lastRoutine, id, CHECK_EVERY_SECONDS)) return false;
  const left = await checksLeft(id);
  if (left <= CHECKS_KEPT_FOR_ENFORCEMENT) {
    log(`#${id}: ${left} check(s) left this hour, keeping them for enforcement`);
    lastRoutine.set(id, now());
    return false;
  }
  lastRoutine.set(id, now());
  log(`#${id}: ${note}`);
  await checkAndSettle(me, id, kind);
  return true;
}

async function enforcementCheck(id) {
  if (!elapsed(lastEnforcement, id, ENFORCEMENT_RETRY_SECONDS)) return false;
  lastEnforcement.set(id, now());
  if ((await checksLeft(id)) === 0) throw new Error("cure window closed but no checks are left this hour");
  log(`#${id}: cure window closed, checking again`);
  await checkAndSettle(me, id, CHECK.Call);
  return true;
}

async function tend(id) {
  if (await settleIfPublished(id)) return;
  const st = await status(id);
  let acted = false;
  if (st === "Active") {
    acted = await routineCheck(id, CHECK.Call, "Active, routine sealed check");
  } else if (st === "MarginCall") {
    const deadline = Number(await escrow(me).cureDeadlineOf(id));
    acted =
      now() >= deadline
        ? await enforcementCheck(id)
        : await routineCheck(id, CHECK.Liquidation, `MarginCall, ${deadline - now()} s left to cure, checking the liquidation line`);
  } else if (st === "Liquidatable") {
    const from = Number(await escrow(me).liquidateFromOf(id));
    if (now() <= from) {
      log(`#${id}: the last seizure got no answer, the borrower has ${from - now()} s to act before the next one`);
      return;
    }
    log(`#${id}: Liquidatable, liquidating`);
    await send("liquidate", escrow(me).liquidate(id, GAS));
    await settleSeize(me, id);
    acted = true;
  } else if (st === "Liquidated" || st === "Closed") {
    mine.delete(id);
  }
  if (acted) log(`#${id}: status ${await status(id)}`);
}

const HEARTBEAT = process.env.KEEPER_HEARTBEAT;

function beat(state) {
  if (!HEARTBEAT) return;
  const draft = `${HEARTBEAT}.tmp`;
  writeFileSync(draft, JSON.stringify({ at: now(), ...state }));
  renameSync(draft, HEARTBEAT);
}

async function round() {
  const balance = await provider.getBalance(me.address);
  if (balance < LOW_BALANCE) await alert(`Calpix keeper: the lender wallet holds ${formatEther(balance)} BNB, below ${formatEther(LOW_BALANCE)}. Top it up or checks and liquidations will stop.`);
  const ids = await myAgreements();
  log(`${ids.length} open agreement(s) of this lender`);
  const errors = [];
  for (const id of ids) {
    try {
      await tend(id);
    } catch (e) {
      const message = `#${id}: ${e.shortMessage ?? e.message}`;
      log(message);
      errors.push(message);
    }
  }
  if (errors.length) await alert(`Calpix keeper: ${errors.length} agreement(s) failed this round. ${errors.join("; ").slice(0, 600)}`);
  beat({ agreements: ids.length, errors: errors.length });
  return errors.length;
}

log(`keeper for lender ${me.address}, every ${CHECK_EVERY_SECONDS} s per agreement${only ? `, agreement #${only} only` : ""}`);
if (once) {
  process.exitCode = (await round()) ? 1 : 0;
  finish();
} else {
  for (;;) {
    try {
      await round();
    } catch (e) {
      log(`round failed: ${e.shortMessage ?? e.message}`);
      await alert(`Calpix keeper: a round failed before reaching any agreement: ${(e.shortMessage ?? e.message).slice(0, 300)}`);
    }
    await new Promise((r) => setTimeout(r, POLL_SECONDS * 1000));
  }
}

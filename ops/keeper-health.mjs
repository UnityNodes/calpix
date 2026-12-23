import { readFileSync } from "node:fs";
import { alert } from "./alert.mjs";

const path = process.env.KEEPER_HEARTBEAT;
const maxAge = Number(process.env.KEEPER_MAX_SILENCE ?? 600);

function problemWith(beat) {
  if (!Number.isFinite(beat.at)) return "the heartbeat has no timestamp";
  const age = Math.floor(Date.now() / 1000) - beat.at;
  if (age > maxAge) return `last round ${age} s ago, more than ${maxAge} s`;
  if (beat.agreements > 0 && beat.errors >= beat.agreements) return `every one of ${beat.agreements} agreement(s) failed in the last round`;
  console.log(`keeper alive: last round ${age} s ago, ${beat.agreements} agreement(s), ${beat.errors} error(s)`);
  return null;
}

let problem;
try {
  problem = problemWith(JSON.parse(readFileSync(path, "utf8")));
} catch (e) {
  problem = `no heartbeat at ${path}: ${e.message}`;
}
if (problem) {
  await alert(`Calpix keeper looks down: ${problem}`);
  process.exitCode = 1;
}

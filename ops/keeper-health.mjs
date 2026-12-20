import { readFileSync } from "node:fs";
import { alert } from "./alert.mjs";

const path = process.env.KEEPER_HEARTBEAT;
const maxAge = Number(process.env.KEEPER_MAX_SILENCE ?? 600);
let problem = null;
try {
  const beat = JSON.parse(readFileSync(path, "utf8"));
  const age = Math.floor(Date.now() / 1000) - beat.at;
  if (age > maxAge) problem = `last round ${age} s ago, more than ${maxAge} s`;
  else console.log(`keeper alive: last round ${age} s ago, ${beat.agreements} agreement(s), ${beat.errors} error(s)`);
} catch (e) {
  problem = `no heartbeat at ${path}: ${e.message}`;
}
if (problem) {
  await alert(`Calpix keeper looks down: ${problem}`);
  process.exitCode = 1;
}

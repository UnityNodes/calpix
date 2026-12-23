import { createServer } from "node:http";
import { readFileSync, renameSync, writeFileSync } from "node:fs";
import { alert } from "./alert.mjs";
import { log, provider } from "./lib.mjs";
import { auditTokens, plans, ready } from "./live/chain.mjs";
import { createLiveRun } from "./live/machine.mjs";
import { warm } from "./live/sealer.mjs";

const PORT = Number(process.env.LIVE_PORT ?? 3141);
const STATE_FILE = process.env.LIVE_STATE ?? new URL("./.live-state.json", import.meta.url).pathname;
const TICK_MS = 15_000;
const MAX_BODY_BYTES = 1024;
const OWNER = /^[A-Za-z0-9-]{16,64}$/;
const POLL_MS = 1000;

provider.pollingInterval = POLL_MS;

function load() {
  try {
    return JSON.parse(readFileSync(STATE_FILE, "utf8"));
  } catch (e) {
    if (e.code !== "ENOENT") log(`live state unreadable, starting empty: ${e.message}`);
    return null;
  }
}

function save(state) {
  const draft = `${STATE_FILE}.tmp`;
  writeFileSync(draft, JSON.stringify(state));
  renameSync(draft, STATE_FILE);
}

const STEP_FAILED = "A call to BSC testnet or to Zama's relayer failed during this step.";

function explain(e) {
  log(`live step failed: ${String(e?.shortMessage ?? e?.message ?? e).slice(0, 400)}`);
  return STEP_FAILED;
}

const live = createLiveRun({ plans, ready, clock: () => Math.floor(Date.now() / 1000), load, save, report: alert, explain });
let auditedAfter = -1;

function reply(res, status, body) {
  res.writeHead(status, { "content-type": "application/json", "cache-control": "no-store" });
  res.end(JSON.stringify(body));
}

function readBody(req) {
  return new Promise((resolve, reject) => {
    let size = 0;
    const chunks = [];
    req.on("data", (chunk) => {
      size += chunk.length;
      if (size > MAX_BODY_BYTES) {
        reject(new Error("body too large"));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on("end", () => resolve(Buffer.concat(chunks).toString("utf8")));
    req.on("error", reject);
  });
}

async function handle(req, res) {
  const url = new URL(req.url, "http://localhost");
  if (req.method === "GET" && url.pathname === "/state") {
    const owner = url.searchParams.get("owner") ?? "";
    return reply(res, 200, live.view(OWNER.test(owner) ? owner : ""));
  }
  if (req.method === "POST" && url.pathname === "/act") {
    const body = JSON.parse(await readBody(req));
    if (typeof body.action !== "string" || typeof body.owner !== "string" || !OWNER.test(body.owner)) {
      return reply(res, 400, { error: "Bad request." });
    }
    const result = await live.act(body.action, body.owner, String(body.ip ?? "").slice(0, 64));
    if (!result.ok) return reply(res, result.status, { error: result.error });
    log(`live ${body.action} accepted`);
    result.done.catch((e) => log(`live ${body.action} crashed: ${e.message}`));
    return reply(res, 202, live.view(body.owner));
  }
  return reply(res, 404, { error: "Not found." });
}

createServer((req, res) => {
  handle(req, res).catch((e) => {
    log(`live request failed: ${e.message}`);
    if (!res.headersSent) reply(res, 400, { error: "Bad request." });
  });
}).listen(PORT, "127.0.0.1", () => log(`live runner on 127.0.0.1:${PORT}, state in ${STATE_FILE}`));

async function housekeeping() {
  await live.tick();
  if (live.active()) return;
  const finished = live.view("").count;
  if (auditedAfter !== finished) {
    auditedAfter = finished;
    if (!(await auditTokens())) await alert("Calpix live run: a demo wallet is short of demo tokens, new runs are refused until it is refilled.");
  }
  await warm(() => live.active());
}

setInterval(() => {
  housekeeping().catch((e) => log(`live janitor failed: ${e.message}`));
}, TICK_MS);

import { createServer } from "node:http";
import { readFileSync, renameSync, writeFileSync } from "node:fs";
import { alert } from "./alert.mjs";
import { log, provider } from "./lib.mjs";
import { createGate } from "./live/gate.mjs";
import { createLimiter } from "./live/limiter.mjs";
import { funded, grant, parseGrant, pool, runningLow } from "./live/sponsor.mjs";

const PORT = Number(process.env.LIVE_PORT ?? 3141);
const STATE_FILE = process.env.LIVE_STATE ?? new URL("./.live-state.json", import.meta.url).pathname;
const GRANTS_FILE = STATE_FILE.replace(/\.json$/, ".grants.json");
const GRANTS_PER_ADDRESS_PER_HOUR = 3;
const GRANTS_PER_DAY = 30;
const MAX_BODY_BYTES = 1024;
const POLL_MS = 1000;
const FUNDED_CACHE_MS = 30_000;
const ATTEMPTS_PER_MINUTE = 12;
const ANSWERS_KEPT = 200;

provider.pollingInterval = POLL_MS;

function load() {
  try {
    return JSON.parse(readFileSync(GRANTS_FILE, "utf8"));
  } catch (e) {
    if (e.code !== "ENOENT") log(`live grants file unreadable, starting empty: ${e.message}`);
    return null;
  }
}

function save(state) {
  const draft = `${GRANTS_FILE}.tmp`;
  writeFileSync(draft, JSON.stringify(state));
  renameSync(draft, GRANTS_FILE);
}

const limiter = createLimiter({ perAddressPerHour: GRANTS_PER_ADDRESS_PER_HOUR, perDay: GRANTS_PER_DAY, clock: () => Math.floor(Date.now() / 1000), load, save });
let open = { value: true, at: 0 };
let lowWarned = false;
const gate = createGate({ perMinute: ATTEMPTS_PER_MINUTE, answersKept: ANSWERS_KEPT, clock: () => Date.now() });

async function fund(to, address) {
  const taken = limiter.take(address);
  if (!taken.ok) return { status: taken.status, body: { error: taken.error } };
  try {
    const sent = await grant(to);
    if (sent.hashes.length === 0) limiter.giveBack(taken.ticket);
    if (sent.status !== 200) return { status: sent.status, body: { error: sent.error } };
    log(`live grant #${limiter.count()} sent`);
    return { status: 200, body: { hashes: sent.hashes, returnTo: sent.returnTo, count: limiter.count() } };
  } catch (e) {
    limiter.giveBack(taken.ticket);
    log(`live grant failed before sending: ${e.message}`);
    return { status: 502, body: { error: "The demo could not send the test BNB just now. Try again." } };
  }
}

async function isOpen() {
  if (Date.now() - open.at > FUNDED_CACHE_MS) {
    const value = await funded();
    if (value && !lowWarned && (await runningLow())) {
      lowWarned = true;
      alert("Calpix live run: the gas pool has only a few grants left. Top it up with live-setup.mjs").catch(() => {});
    } else if (lowWarned && !(await runningLow())) lowWarned = false;
    if (!value && open.value) alert("Calpix live run: the gas pool is nearly empty, grants are closed until it is topped up with live-setup.mjs").catch(() => {});
    open = { value, at: Date.now() };
  }
  return open.value;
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

function reply(res, status, body) {
  res.writeHead(status, { "content-type": "application/json", "cache-control": "no-store" });
  res.end(JSON.stringify(body));
}

async function handle(req, res) {
  const url = new URL(req.url, "http://localhost");
  if (url.pathname !== "/grant") return reply(res, 404, { error: "Not found." });
  if (req.method === "GET") return reply(res, 200, { pool, count: limiter.count(), open: await isOpen() });
  if (req.method !== "POST") return reply(res, 405, { error: "Method not allowed." });
  const body = JSON.parse(await readBody(req));
  const to = parseGrant(body.lender, body.borrower);
  if (!to) return reply(res, 400, { error: "Bad request." });
  const address = String(body.ip ?? "").slice(0, 64);
  if (gate.tooMany(address)) return reply(res, 429, { error: "Too many tries from this address. Wait a minute and try again." });
  const answer = await gate.once(`${to.lender}:${to.borrower}`, () => fund(to, address));
  return reply(res, answer.status, answer.body);
}

createServer((req, res) => {
  handle(req, res).catch((e) => {
    log(`live request failed: ${e.message}`);
    reply(res, 400, { error: "Bad request." });
  });
}).listen(PORT, "127.0.0.1", () => log(`live faucet listening on 127.0.0.1:${PORT}, ${limiter.count()} grants so far`));

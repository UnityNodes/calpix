import "server-only";
import { readFile, rename, writeFile } from "node:fs/promises";
import path from "node:path";
import { createPublicClient, fallback, http, parseEventLogs, type PublicClient } from "viem";
import { bscTestnet } from "viem/chains";
import deployment from "./deployment.json";
import { RPC_URLS } from "./config";
import { escrowAbi } from "./escrow-abi";
import seed from "./timeline-seed.json";

const CHECK_NAME = ["None", "Call", "Liquidation", "Close", "Seize"];
const STATUS = ["None", "Open", "Active", "MarginCall", "Liquidatable", "Liquidated", "Closed"];
const CACHE_FILE = process.env.TIMELINE_CACHE ?? path.join(process.cwd(), ".timeline-cache.json");
const RESCAN_AFTER_MS = 10_000;
const ANSWER_WITHIN_MS = 8_000;
const CHUNK_ATTEMPTS = 6;
const RETRY_PAUSE_MS = 4_000;
const SAVE_EVERY_CHUNKS = 10;
const CATCH_UP_PAUSE_MS = 2_500;
const RETRY_SCAN_AFTER_MS = 30_000;
const CONFIRMATIONS = 5n;
const KEEP_UP_EVERY_MS = 60_000;

type TimelineEntry = {
  block: number;
  time: number;
  tx: `0x${string}`;
  event: string;
  says: string;
};

type Stored = { escrow: string; scannedTo: number; entries: Record<string, TimelineEntry[]> };
type Source = { client: PublicClient; span: bigint };

const escrow = deployment.CalpixEscrow as `0x${string}`;
const firstBlock = BigInt(deployment.CalpixEscrowBlock);

function source(url: string, span: bigint): Source {
  return {
    client: createPublicClient({ chain: bscTestnet, transport: http(url, { timeout: 8_000, retryCount: 0 }) }),
    span,
  };
}

const sources: Source[] = [
  ...(process.env.LOG_RPC_URL ? [source(process.env.LOG_RPC_URL, 10_000n)] : []),
  source("https://bsc-testnet-rpc.publicnode.com", 10_000n),
  source("https://bnb-testnet.api.onfinality.io/public", 3_000n),
  source("https://97.rpc.thirdweb.com", 1_000n),
];

const headers = createPublicClient({
  chain: bscTestnet,
  transport: fallback(
    ["https://bsc-testnet-rpc.publicnode.com", ...RPC_URLS].map((url) => http(url, { timeout: 8_000, retryCount: 1 })),
  ),
});

const byId = new Map<string, TimelineEntry[]>();
const blockTime = new Map<bigint, number>();
let scannedTo = firstBlock - 1n;
let loaded: Promise<void> | null = null;
let running: Promise<boolean> | null = null;
let lastScan = 0;
let lastFailure = 0;
let keeping = false;

function describe(name: string, args: Record<string, unknown>) {
  const kind = CHECK_NAME[Number(args.kind ?? 0)]?.toLowerCase();
  switch (name) {
    case "Opened":
      return "Agreement opened. Parties and tokens are public; principal, fee and the three lines are ciphertexts.";
    case "Accepted":
      return "Borrower accepted a hash of the exact terms.";
    case "CollateralPosted":
      return "Collateral posted. The amount is a ciphertext.";
    case "CollateralWithdrawn":
      return "Collateral withdrawal requested. Amount and outcome are ciphertexts.";
    case "Drawn":
      return "Draw executed. Whether it paid the principal or zero is not visible.";
    case "Repaid":
      return "Repayment. The amount is a ciphertext.";
    case "CheckSealed":
      return `A ${kind} check was computed. Its answer is readable only by the parties and their auditor.`;
    case "CheckRequested":
      return kind === "close"
        ? "Borrower asked to close. The bit 'debt is zero' is published."
        : kind === "seize"
          ? "Lender started the seizure. The bit 'still short' is published."
          : `A party published the ${kind} bit, because the status has to move.`;
    case "CheckCancelled":
      return `A pending ${kind} request was dropped.`;
    case "CheckSettled":
      return `Zama's KMS signed the bit: ${args.result ? "yes" : "no"}. Status is now ${STATUS[Number(args.status ?? 0)]}.`;
    case "AuditorProposed":
      return "Lender proposed an auditor.";
    case "AuditorSet":
      return BigInt((args.auditor as string) ?? "0x0") === 0n ? "The auditor was removed." : "Borrower accepted the auditor, who can read from now on.";
    case "Cancelled":
      return "Lender cancelled before the draw. Collateral went back.";
    default:
      return name;
  }
}

function adopt(stored: Stored) {
  if (stored.escrow.toLowerCase() !== escrow.toLowerCase()) return;
  if (BigInt(stored.scannedTo) <= scannedTo) return;
  const next = new Map<string, TimelineEntry[]>();
  for (const [id, entries] of Object.entries(stored.entries)) {
    if (!Array.isArray(entries)) throw new Error(`timeline cache entry ${id} is not a list`);
    next.set(id, [...entries]);
  }
  byId.clear();
  for (const [id, entries] of next) byId.set(id, entries);
  scannedTo = BigInt(stored.scannedTo);
}

async function load() {
  adopt(seed as Stored);
  try {
    adopt(JSON.parse(await readFile(CACHE_FILE, "utf8")) as Stored);
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== "ENOENT") console.error("timeline cache unreadable", error);
  }
}

async function save() {
  const stored: Stored = { escrow, scannedTo: Number(scannedTo), entries: Object.fromEntries(byId) };
  try {
    const draft = `${CACHE_FILE}.tmp`;
    await writeFile(draft, JSON.stringify(stored));
    await rename(draft, CACHE_FILE);
  } catch (error) {
    console.error("timeline cache not written", error);
  }
}

async function timeOf(block: bigint) {
  const known = blockTime.get(block);
  if (known) return known;
  const b = await headers.getBlock({ blockNumber: block });
  const t = Number(b.timestamp);
  blockTime.set(block, t);
  return t;
}

async function readChunk({ client, span }: Source, from: bigint, head: bigint) {
  const to = from + span - 1n > head ? head : from + span - 1n;
  if ((await client.getBlockNumber()) < to) throw new Error("log source is behind the scanned range");
  const raw = await client.getLogs({ address: escrow, fromBlock: from, toBlock: to });
  const logs = parseEventLogs({ abi: escrowAbi, logs: raw });
  const found: { id: string; entry: TimelineEntry }[] = [];
  for (const log of logs) {
    const args = log.args as Record<string, unknown>;
    if (args.id === undefined) continue;
    found.push({
      id: String(args.id),
      entry: {
        block: Number(log.blockNumber),
        time: await timeOf(log.blockNumber),
        tx: log.transactionHash,
        event: log.eventName,
        says: describe(log.eventName, args),
      },
    });
  }
  return { to, found };
}

function pause(ms: number) {
  return new Promise<void>((resolve) => setTimeout(resolve, ms));
}

async function nextChunk(from: bigint, head: bigint) {
  let failure: unknown;
  for (let attempt = 1; attempt <= CHUNK_ATTEMPTS; attempt++) {
    for (const candidate of sources) {
      try {
        return await readChunk(candidate, from, head);
      } catch (error) {
        failure = error;
      }
    }
    await pause(RETRY_PAUSE_MS * attempt);
  }
  throw failure;
}

async function scan() {
  try {
    const head = (await headers.getBlockNumber()) - CONFIRMATIONS;
    let chunks = 0;
    while (scannedTo < head) {
      const { to, found } = await nextChunk(scannedTo + 1n, head);
      for (const { id, entry } of found) byId.set(id, [...(byId.get(id) ?? []), entry]);
      scannedTo = to;
      chunks += 1;
      if (chunks % SAVE_EVERY_CHUNKS === 0) await save();
      if (scannedTo < head) await pause(CATCH_UP_PAUSE_MS);
    }
    lastScan = Date.now();
    await save();
    return true;
  } catch (error) {
    console.error("timeline scan stopped at block", Number(scannedTo), error);
    lastFailure = Date.now();
    await save();
    return false;
  }
}

function startScan() {
  running ??= scan().finally(() => {
    running = null;
  });
}

function keepUp() {
  if (keeping) return;
  keeping = true;
  setInterval(startScan, KEEP_UP_EVERY_MS).unref();
}

export async function timeline(id: string) {
  loaded ??= load();
  await loaded;
  keepUp();
  const fresh = Date.now() - lastScan < RESCAN_AFTER_MS;
  const coolingDown = Date.now() - lastFailure < RETRY_SCAN_AFTER_MS;
  if (!fresh && !coolingDown) startScan();
  const complete = fresh || (running !== null && (await Promise.race([running, pause(ANSWER_WITHIN_MS).then(() => false)])));
  return { entries: byId.get(id) ?? [], complete, scannedTo: Number(scannedTo) };
}

import { readFileSync, readdirSync } from "node:fs";

const root = new URL("..", import.meta.url).pathname;
const deployments = JSON.parse(readFileSync(`${root}deployments/bsc-testnet.json`, "utf8"));
const escrow = deployments.CalpixEscrow.toLowerCase();
const RPCS = [
  process.env.BSC_RPC,
  "https://data-seed-prebsc-1-s1.bnbchain.org:8545",
  "https://data-seed-prebsc-2-s1.bnbchain.org:8545",
  "https://bsc-testnet-rpc.publicnode.com",
  "https://bnb-testnet.api.onfinality.io/public",
].filter(Boolean);

const SECRETS = {
  "principal $5": 5_000_000n,
  "principal $10": 10_000_000n,
  "principal $1": 1_000_000n,
  "fee $0.05": 50_000n,
  "fee $0.10": 100_000n,
  "debt $5.05": 5_050_000n,
  "debt $10.10": 10_100_000n,
  "repaid $3": 3_000_000n,
  "total $7": 7_000_000n,
  "cap $8": 8_000_000n,
  "opening line 174%": 17_400n,
  "call line 153%": 15_300n,
  "liquidation line 143%": 14_300n,
  "collateral 0.03": 30_000n,
  "collateral 0.02": 20_000n,
  "collateral 0.032": 32_000n,
  "top-up 0.002": 2_000n,
  "seized 0.022563": 22_563n,
  "refund 0.009437": 9_437n,
};

const PUBLIC_SCALARS = { MAX_RATIO_BPS: 1_000_000n, BPS: 10_000n };

for (const [name, v] of Object.entries(SECRETS)) {
  const same = Object.entries(PUBLIC_SCALARS).find(([, p]) => p === v);
  if (same) {
    console.log(`not scanned: ${name} equals ${same[0]}, a public constant the contract passes to FHE operations in clear`);
    delete SECRETS[name];
  }
}

const words = (hex) => {
  const h = hex.replace(/^0x/, "");
  const out = [];
  for (let i = 0; i + 64 <= h.length; i += 64) out.push(BigInt("0x" + h.slice(i, i + 64)));
  return out;
};

export function findSecrets(tx, receipt) {
  const hits = [];
  const fields = [["calldata", words(tx.input.slice(10))]];
  for (const [i, log] of receipt.logs.entries()) {
    fields.push([`log ${i} data`, words(log.data)]);
    fields.push([`log ${i} topics`, log.topics.slice(1).map((t) => BigInt(t))]);
  }
  for (const [where, ws] of fields)
    for (const w of ws) for (const [name, v] of Object.entries(SECRETS)) if (w === v) hits.push(`${name} in ${where}`);
  return hits;
}

async function rpc(method, params) {
  let last;
  for (const url of RPCS) {
    for (let attempt = 0; attempt < 3; attempt++) {
      try {
        const res = await fetch(url, {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ jsonrpc: "2.0", id: 1, method, params }),
          signal: AbortSignal.timeout(15_000),
        });
        const body = await res.json();
        if (body.result) return body.result;
        if ("result" in body) {
          last = new Error(`${url}: no data for ${method} ${params[0]}`);
          break;
        }
        last = new Error(`${url}: ${JSON.stringify(body.error ?? body).slice(0, 120)}`);
      } catch (e) {
        last = e;
      }
      await new Promise((r) => setTimeout(r, 1000 * (attempt + 1)));
    }
  }
  throw last;
}

function selfTest() {
  const planted = "0x12345678" + "0".repeat(64 - 6) + "989680";
  const hits = findSecrets({ input: planted }, { logs: [] });
  if (!hits.includes("principal $10 in calldata")) throw new Error("self-test: a planted $10 principal was not found");
  const inLog = findSecrets({ input: "0x12345678" }, { logs: [{ data: "0x" + "0".repeat(60) + "5823", topics: ["0x00"] }] });
  if (!inLog.includes("seized 0.022563 in log 0 data")) throw new Error("self-test: a planted seized amount in an event was not found");
  const clean = findSecrets({ input: "0x12345678" + "ab".repeat(32) }, { logs: [] });
  if (clean.length) throw new Error("self-test: a random word was flagged");
}

selfTest();
const logs = readdirSync(`${root}deployments`).filter((f) => /-v6\.log$/.test(f));
const hashes = [...new Set(logs.flatMap((f) => readFileSync(`${root}deployments/${f}`, "utf8").match(/0x[0-9a-f]{64}/g) ?? []))];
let scanned = 0;
const leaks = [];
for (const hash of hashes) {
  const tx = await rpc("eth_getTransactionByHash", [hash]);
  if (tx.to?.toLowerCase() !== escrow) continue;
  const receipt = await rpc("eth_getTransactionReceipt", [hash]);
  scanned++;
  for (const hit of findSecrets(tx, receipt)) leaks.push(`${hash} ${hit}`);
}
const MIN_SCANNED = 60;
console.log(`scanned ${scanned} escrow transactions from ${logs.length} run logs for ${Object.keys(SECRETS).length} known amounts`);
if (scanned < MIN_SCANNED) {
  console.error(`expected at least ${MIN_SCANNED} escrow transactions, found ${scanned}`);
  process.exit(1);
}
if (leaks.length) {
  console.error(leaks.join("\n"));
  process.exit(1);
}
console.log("no known amount appears in calldata, event data or event topics");

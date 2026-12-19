import "server-only";
import { createPublicClient, http, parseEventLogs } from "viem";
import { bscTestnet } from "viem/chains";
import deployment from "./deployment.json";
import { escrowAbi } from "./escrow-abi";

const LOG_RPC = process.env.LOG_RPC_URL ?? "https://bsc-testnet-rpc.publicnode.com";
const CHUNK = 40_000n;
const CHECK_NAME = ["None", "Call", "Liquidation", "Close", "Seize"];
const STATUS = ["None", "Open", "Active", "MarginCall", "Liquidatable", "Liquidated", "Closed"];

export type TimelineEntry = {
  block: number;
  time: number;
  tx: `0x${string}`;
  event: string;
  says: string;
};

const client = createPublicClient({ chain: bscTestnet, transport: http(LOG_RPC, { timeout: 20_000, retryCount: 2 }) });
const escrow = deployment.CalpixEscrow as `0x${string}`;
const byId = new Map<string, TimelineEntry[]>();
const blockTime = new Map<bigint, number>();
let scannedTo = BigInt(deployment.CalpixEscrowBlock) - 1n;
let running: Promise<void> | null = null;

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
      return `A ${kind} check was computed. Its answer is readable by the two parties only.`;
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
      return "The auditor was set or removed.";
    case "Cancelled":
      return "Lender cancelled before the draw. Collateral went back.";
    default:
      return name;
  }
}

async function timeOf(block: bigint) {
  const known = blockTime.get(block);
  if (known) return known;
  const b = await client.getBlock({ blockNumber: block });
  const t = Number(b.timestamp);
  blockTime.set(block, t);
  return t;
}

async function scan() {
  const head = await client.getBlockNumber();
  while (scannedTo < head) {
    const from = scannedTo + 1n;
    const to = from + CHUNK > head ? head : from + CHUNK;
    const raw = await client.getLogs({ address: escrow, fromBlock: from, toBlock: to });
    const logs = parseEventLogs({ abi: escrowAbi, logs: raw });
    for (const log of logs) {
      const args = log.args as Record<string, unknown>;
      if (args.id === undefined) continue;
      const key = String(args.id);
      const list = byId.get(key) ?? [];
      list.push({
        block: Number(log.blockNumber),
        time: await timeOf(log.blockNumber),
        tx: log.transactionHash,
        event: log.eventName,
        says: describe(log.eventName, args),
      });
      byId.set(key, list);
    }
    scannedTo = to;
  }
}

export async function timeline(id: string) {
  running ??= scan().finally(() => {
    running = null;
  });
  await running;
  return byId.get(id) ?? [];
}

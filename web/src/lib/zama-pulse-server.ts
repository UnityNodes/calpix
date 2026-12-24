import "server-only";
import { bscTestnet as bscFhe } from "@zama-fhe/sdk/chains";
import { createPublicClient, http, keccak256, toHex, type Hex, type PublicClient } from "viem";
import { judge, sampleHandles, type AllowedLog, type Pulse } from "./zama-pulse";

const CIPHERTEXT_COMMITS = "0xe327808c4ad514d6bd405e1f12cc86fcd08e5228";
const ALLOWED = keccak256(toHex("Allowed(address,address,bytes32)"));
const READY = keccak256(toHex("AddCiphertextMaterialConsensus(bytes32,uint256,bytes32,bytes32,address[])"));
const NEWEST_BLOCK_AGE = 200n;
const WINDOW_BLOCKS = 1_800n;
const REQUEST_TIMEOUT_MS = 6_000;
const FRESH_FOR_MS = 60_000;

type RawLog = AllowedLog & { topics: Hex[] };

const client = (url: string) => createPublicClient({ transport: http(url, { timeout: REQUEST_TIMEOUT_MS, retryCount: 0 }) });
const hosts = ["https://bsc-testnet-rpc.publicnode.com", "https://bnb-testnet.api.onfinality.io/public"].map(client);
const gateway = client(process.env.ZAMA_GATEWAY_RPC_URL ?? "https://rpc-zama-testnet-0.t.conduit.xyz");

let last: Pulse | null = null;
let running: Promise<Pulse> | null = null;

function getLogs(from: PublicClient, address: string, fromBlock: Hex, toBlock: Hex | "latest", topics: (Hex | Hex[])[]) {
  return from.request({ method: "eth_getLogs", params: [{ address: address as Hex, fromBlock, toBlock, topics }] }) as Promise<RawLog[]>;
}

async function recentlyAllowed() {
  let failure: unknown;
  for (const host of hosts) {
    try {
      const newest = (await host.getBlockNumber()) - NEWEST_BLOCK_AGE;
      return await getLogs(host, bscFhe.aclContractAddress, toHex(newest - WINDOW_BLOCKS), toHex(newest), [ALLOWED]);
    } catch (error) {
      failure = error;
    }
  }
  throw failure;
}

async function measure(): Promise<Pulse> {
  try {
    const asked = sampleHandles(await recentlyAllowed()) as Hex[];
    const ready = asked.length ? await getLogs(gateway, CIPHERTEXT_COMMITS, "0x0", "latest", [READY, asked]) : [];
    return { state: judge(asked, ready.map((l) => l.topics[1])), checkedAt: Date.now() };
  } catch (error) {
    console.error("zama pulse not measured", error);
    return { state: "unknown", checkedAt: Date.now() };
  }
}

export async function pulse() {
  if (last && Date.now() - last.checkedAt < FRESH_FOR_MS) return last;
  running ??= measure().finally(() => {
    running = null;
  });
  last = await running;
  return last;
}

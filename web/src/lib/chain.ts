import { createPublicClient, fallback, http, type Address } from "viem";
import { bscTestnet } from "viem/chains";
import { createConfig } from "wagmi";
import { injected } from "wagmi/connectors";
import { escrowAbi } from "./escrow-abi";
import { demoFeedsAbi, feedAbi } from "./abi";
import { ADDR, RPC_URLS } from "./config";

const transport = () => fallback(RPC_URLS.map((url) => http(url, { retryCount: 1, timeout: 12_000 })), { rank: false });

export const publicClient = createPublicClient({ chain: bscTestnet, transport: transport(), batch: { multicall: true } });

export const wagmiConfig = createConfig({
  chains: [bscTestnet],
  connectors: [injected()],
  transports: { [bscTestnet.id]: transport() },
  ssr: true,
});

const STATUS = ["None", "Open", "Active", "MarginCall", "Liquidatable", "Liquidated", "Closed"] as const;
export type Status = (typeof STATUS)[number];
export const CHECK = { Call: 1, Liquidation: 2, Close: 3 } as const;
const CHECK_NAME = ["None", "Call", "Liquidation", "Close", "Seize"] as const;

export type PendingCheck = { kind: (typeof CHECK_NAME)[number]; requestedAt: number; publishedAt: number };

export type Agreement = {
  id: bigint;
  lender: Address;
  borrower: Address;
  collateralToken: Address;
  debtToken: Address;
  priceFeed: Address;
  cureWindow: number;
  term: number;
  maxPriceAge: number;
  penaltyBps: number;
  dueAt: number;
  termsHash: `0x${string}`;
  closingAt: number;
  status: Status;
  accepted: boolean;
  cureDeadline: number;
  auditor: { account: Address; until: number; proposed: Address; proposedUntil: number };
  checks: { lender: PendingCheck; borrower: PendingCheck };
  seizingAt: number;
  liquidateFrom: number;
};

const escrow = { address: ADDR.escrow, abi: escrowAbi } as const;

async function agreementCount() {
  return publicClient.readContract({ ...escrow, functionName: "agreementCount" });
}

export async function readPending(id: bigint, requester: Address): Promise<PendingCheck> {
  const [kind, requestedAt, publishedAt] = await publicClient.readContract({ ...escrow, functionName: "pendingOf", args: [id, requester] });
  return { kind: CHECK_NAME[Number(kind)], requestedAt: Number(requestedAt), publishedAt: Number(publishedAt) };
}

export async function readAgreement(id: bigint): Promise<Agreement> {
  const [terms, status, accepted, cure, auditor, dueAt, termsHash, closing, seizing, liquidateFrom] = await Promise.all([
    publicClient.readContract({ ...escrow, functionName: "termsOf", args: [id] }),
    publicClient.readContract({ ...escrow, functionName: "statusOf", args: [id] }),
    publicClient.readContract({ ...escrow, functionName: "isAccepted", args: [id] }),
    publicClient.readContract({ ...escrow, functionName: "cureDeadlineOf", args: [id] }),
    publicClient.readContract({ ...escrow, functionName: "auditorOf", args: [id] }),
    publicClient.readContract({ ...escrow, functionName: "dueAtOf", args: [id] }),
    publicClient.readContract({ ...escrow, functionName: "termsHashOf", args: [id] }),
    publicClient.readContract({ ...escrow, functionName: "closingOf", args: [id] }),
    publicClient.readContract({ ...escrow, functionName: "seizingOf", args: [id] }),
    publicClient.readContract({ ...escrow, functionName: "liquidateFromOf", args: [id] }),
  ]);
  const [asLender, asBorrower] = await Promise.all([readPending(id, terms.lender), readPending(id, terms.borrower)]);
  return {
    id,
    lender: terms.lender,
    borrower: terms.borrower,
    collateralToken: terms.collateralToken,
    debtToken: terms.debtToken,
    priceFeed: terms.priceFeed,
    cureWindow: Number(terms.cureWindow),
    term: Number(terms.term),
    maxPriceAge: Number(terms.maxPriceAge),
    penaltyBps: Number(terms.penaltyBps),
    dueAt: Number(dueAt),
    termsHash,
    closingAt: Number(closing[0]),
    status: STATUS[Number(status)],
    accepted,
    cureDeadline: Number(cure),
    auditor: {
      account: auditor.account,
      until: Number(auditor.until),
      proposed: auditor.proposed,
      proposedUntil: Number(auditor.proposedUntil),
    },
    checks: { lender: asLender, borrower: asBorrower },
    seizingAt: Number(seizing[0]),
    liquidateFrom: Number(liquidateFrom),
  };
}

export async function readAll(): Promise<Agreement[]> {
  const count = Number(await agreementCount());
  const ids = Array.from({ length: count }, (_, i) => BigInt(count - i));
  return Promise.all(ids.map(readAgreement));
}

export async function readPrice(feed: Address) {
  const [, answer, , updatedAt] = await publicClient.readContract({ address: feed, abi: feedAbi, functionName: "latestRoundData" });
  return { usd: Number(answer) / 1e8, updatedAt: Number(updatedAt) };
}

export async function readFeedOwner(feed: Address) {
  try {
    return await publicClient.readContract({ address: feed, abi: feedAbi, functionName: "owner" });
  } catch {
    return undefined;
  }
}

export async function readDemoFeed(owner: Address) {
  return publicClient.readContract({ address: ADDR.demoFeeds, abi: demoFeedsAbi, functionName: "feedOf", args: [owner] });
}

export async function readHandles(id: bigint) {
  const [principal, fee, collateral, debt, thresholds, totalCap] = await Promise.all([
    publicClient.readContract({ ...escrow, functionName: "principalOf", args: [id] }),
    publicClient.readContract({ ...escrow, functionName: "feeOf", args: [id] }),
    publicClient.readContract({ ...escrow, functionName: "collateralOf", args: [id] }),
    publicClient.readContract({ ...escrow, functionName: "debtOf", args: [id] }),
    publicClient.readContract({ ...escrow, functionName: "thresholdsOf", args: [id] }),
    publicClient.readContract({ ...escrow, functionName: "totalCapOf", args: [id] }),
  ]);
  return { principal, fee, collateral, debt, initBps: thresholds[0], callBps: thresholds[1], liqBps: thresholds[2], totalCap };
}

export async function readOwed(borrower: `0x${string}`, debtToken: `0x${string}`) {
  return publicClient.readContract({ ...escrow, functionName: "owedOf", args: [borrower, debtToken] });
}

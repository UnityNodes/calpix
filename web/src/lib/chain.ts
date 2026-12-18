import { createPublicClient, fallback, http, type Address } from "viem";
import { bscTestnet } from "viem/chains";
import { createConfig } from "wagmi";
import { injected } from "wagmi/connectors";
import { escrowAbi } from "./escrow-abi";
import { feedAbi } from "./abi";
import { ADDR, RPC_URLS } from "./config";

const transport = () => fallback(RPC_URLS.map((url) => http(url, { retryCount: 1, timeout: 12_000 })), { rank: false });

export const publicClient = createPublicClient({ chain: bscTestnet, transport: transport(), batch: { multicall: true } });

export const wagmiConfig = createConfig({
  chains: [bscTestnet],
  connectors: [injected()],
  transports: { [bscTestnet.id]: transport() },
  ssr: true,
});

export const STATUS = ["None", "Open", "Active", "MarginCall", "Liquidatable", "Liquidated", "Closed"] as const;
export type Status = (typeof STATUS)[number];
export const CHECK = { Call: 1, Liquidation: 2, Close: 3 } as const;
export const CHECK_NAME = ["None", "Call", "Liquidation", "Close", "Seize"] as const;

export type Agreement = {
  id: bigint;
  lender: Address;
  borrower: Address;
  collateralToken: Address;
  debtToken: Address;
  priceFeed: Address;
  cureWindow: number;
  penaltyBps: number;
  status: Status;
  accepted: boolean;
  cureDeadline: number;
  auditor: { account: Address; until: number; proposed: Address; proposedUntil: number };
  pending: { kind: (typeof CHECK_NAME)[number]; requestedAt: number; publishedAt: number };
};

const escrow = { address: ADDR.escrow, abi: escrowAbi } as const;

export async function agreementCount() {
  return publicClient.readContract({ ...escrow, functionName: "agreementCount" });
}

export async function readAgreement(id: bigint): Promise<Agreement> {
  const [terms, status, accepted, cure, auditor, pending] = await Promise.all([
    publicClient.readContract({ ...escrow, functionName: "termsOf", args: [id] }),
    publicClient.readContract({ ...escrow, functionName: "statusOf", args: [id] }),
    publicClient.readContract({ ...escrow, functionName: "isAccepted", args: [id] }),
    publicClient.readContract({ ...escrow, functionName: "cureDeadlineOf", args: [id] }),
    publicClient.readContract({ ...escrow, functionName: "auditorOf", args: [id] }),
    publicClient.readContract({ ...escrow, functionName: "pendingOf", args: [id] }),
  ]);
  return {
    id,
    lender: terms.lender,
    borrower: terms.borrower,
    collateralToken: terms.collateralToken,
    debtToken: terms.debtToken,
    priceFeed: terms.priceFeed,
    cureWindow: Number(terms.cureWindow),
    penaltyBps: Number(terms.penaltyBps),
    status: STATUS[Number(status)],
    accepted,
    cureDeadline: Number(cure),
    auditor: {
      account: auditor.account,
      until: Number(auditor.until),
      proposed: auditor.proposed,
      proposedUntil: Number(auditor.proposedUntil),
    },
    pending: { kind: CHECK_NAME[Number(pending[0])], requestedAt: Number(pending[1]), publishedAt: Number(pending[2]) },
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

export async function readHandles(id: bigint) {
  const [principal, collateral, debt, thresholds] = await Promise.all([
    publicClient.readContract({ ...escrow, functionName: "principalOf", args: [id] }),
    publicClient.readContract({ ...escrow, functionName: "collateralOf", args: [id] }),
    publicClient.readContract({ ...escrow, functionName: "debtOf", args: [id] }),
    publicClient.readContract({ ...escrow, functionName: "thresholdsOf", args: [id] }),
  ]);
  return { principal, collateral, debt, initBps: thresholds[0], callBps: thresholds[1], liqBps: thresholds[2] };
}

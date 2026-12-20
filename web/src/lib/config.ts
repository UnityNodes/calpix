import deployment from "./deployment.json";

export const DEMO_AUDITOR = {
  address: deployment.demoAuditor as `0x${string}`,
  key: deployment.demoAuditorPrivateKey as `0x${string}`,
};

export const ADDR = {
  escrow: deployment.CalpixEscrow as `0x${string}`,
  cwbnb: deployment.ConfidentialWBNB as `0x${string}`,
  wbnb: deployment.WBNB as `0x${string}`,
  cusdc: deployment.cUSDCMock as `0x${string}`,
  usdc: deployment.USDCMock as `0x${string}`,
  chainlinkBnbUsd: deployment.priceFeedBNBUSD as `0x${string}`,
  demoFeed: deployment.DemoPriceFeed as `0x${string}`,
  demoFeeds: deployment.DemoFeeds as `0x${string}`,
};

export const RPC_URLS = [
  process.env.NEXT_PUBLIC_RPC_URL ?? "https://bsc-testnet-rpc.publicnode.com",
  "https://data-seed-prebsc-1-s1.bnbchain.org:8545",
  "https://data-seed-prebsc-2-s1.bnbchain.org:8545",
];
export const RPC_URL = RPC_URLS[0];
export const EXPLORER = "https://testnet.bscscan.com";
export const COLLATERAL_SCALE = 10n ** 12n;
export const UNITS = 10n ** 6n;
export const NO_CAP = 2n ** 64n - 1n;

export const TOKENS: Record<string, { symbol: string; label: string }> = {
  [ADDR.cwbnb.toLowerCase()]: { symbol: "cWBNB", label: "Confidential WBNB" },
  [ADDR.cusdc.toLowerCase()]: { symbol: "cUSDC", label: "Zama cUSDC mock" },
};

export function feedInfo(feed: string) {
  return feed.toLowerCase() === ADDR.chainlinkBnbUsd.toLowerCase()
    ? { label: "Chainlink BNB / USD", demo: false }
    : { label: "Demo BNB / USD, set by its owner", demo: true };
}


import deployment from "./deployment.json";

export const ADDR = {
  escrow: deployment.CalpixEscrow as `0x${string}`,
  cwbnb: deployment.ConfidentialWBNB as `0x${string}`,
  wbnb: deployment.WBNB as `0x${string}`,
  cusdc: deployment.cUSDCMock as `0x${string}`,
  usdc: deployment.USDCMock as `0x${string}`,
  chainlinkBnbUsd: deployment.priceFeedBNBUSD as `0x${string}`,
  demoFeed: deployment.DemoPriceFeed as `0x${string}`,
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

export const TOKENS: Record<string, { symbol: string; label: string }> = {
  [ADDR.cwbnb.toLowerCase()]: { symbol: "cWBNB", label: "Confidential WBNB" },
  [ADDR.cusdc.toLowerCase()]: { symbol: "cUSDC", label: "Zama cUSDC mock" },
};

export const FEEDS: Record<string, { label: string; demo: boolean }> = {
  [ADDR.chainlinkBnbUsd.toLowerCase()]: { label: "Chainlink BNB / USD", demo: false },
  [ADDR.demoFeed.toLowerCase()]: { label: "Demo BNB / USD, set by hand", demo: true },
};

export const RELAYER_CONFIG = {
  chainId: 97,
  gatewayChainId: 10901,
  network: RPC_URL,
  relayerUrl: "https://relayer.testnet.zama.org",
  aclContractAddress: "0x9Adac873Ae2f737AF011f0778305Cff0B220ac36",
  kmsContractAddress: "0x1F7CAD0c05fDED5F988683AdfDB4F242b310cdcB",
  inputVerifierContractAddress: "0xDd378841F0125656b97818d9d371e1027Df4c424",
  verifyingContractAddressDecryption: "0x5D8BD78e2ea6bbE41f26dFe9fdaEAa349e077478",
  verifyingContractAddressInputVerification: "0x483b9dE06E4E4C7D35CCf5837A1668487406D955",
} as const;

export type Leaf = {
  n: number;
  key: "pact" | "pledge" | "draw" | "call" | "cure" | "seize";
  title: string;
  body: string;
  publicSees: string;
  partiesSee: string;
  tone: "peach" | "tide" | "coral";
  ratio?: number;
  txs: Array<{ label: string; hash: `0x${string}` }>;
};

export const RUN = {
  agreement: 2,
  date: "16 Dec 2026",
  closedAgreement: 4,
};

export const LEAVES: Leaf[] = [
  {
    n: 1,
    key: "pact",
    title: "Pact",
    body: "The lender writes the terms. Principal, opening ratio, call line and liquidation line are encrypted in the browser before they reach the chain.",
    publicSees: "Who the parties are, which tokens, which price feed, a 120 s cure window, a 5% penalty.",
    partiesSee: "$10 principal. Open at 174%, call at 153%, liquidate at 143%.",
    tone: "peach",
    txs: [{ label: "open", hash: "0x3fb9bf2212a6c28987f87a179970f70eea409338703a1c70a2bd3a81736df042" }],
  },
  {
    n: 2,
    key: "pledge",
    title: "Pledge",
    body: "The borrower accepts the terms and posts collateral as a confidential token transfer into the escrow.",
    publicSees: "Collateral moved. Not how much.",
    partiesSee: "0.03 cWBNB pledged.",
    tone: "peach",
    txs: [
      { label: "accept", hash: "0x64c2a9d990029110f68e82101ce38a5d0f415e330fe13af2b000a7454df5ca30" },
      { label: "post", hash: "0xf74e930d674c37dd47fe894ae1a985d1941ec14aa7e0d7c7ea6458434eed39e3" },
    ],
  },
  {
    n: 3,
    key: "draw",
    ratio: 180,
    title: "Draw",
    body: "The escrow checks the opening ratio on encrypted numbers and pays the principal. If the collateral falls short it pays zero, and outsiders cannot tell which happened.",
    publicSees: "A draw happened. Status Active.",
    partiesSee: "$10 cUSDC paid at BNB $600, ratio 180%.",
    tone: "tide",
    txs: [{ label: "draw", hash: "0x612fcb3712833ab24d205408c8519364cd4b02c8fb7961e254034068d7c946a8" }],
  },
  {
    n: 4,
    key: "call",
    ratio: 150,
    title: "Call",
    body: "BNB falls to $500. A party asks for a check. The chain decrypts a single yes or no: is the loan below the call line? Yes, so the cure window starts.",
    publicSees: "One bit: below the call line. Status MarginCall.",
    partiesSee: "Ratio 150%, deadline 120 s away.",
    tone: "coral",
    txs: [
      { label: "check", hash: "0x83b70911b15e7fd92e77e196dbdb063ab2b24a9b1489f4b8fbc84d0ff19f8988" },
      { label: "settle", hash: "0x9ada5ad6faf49a3d0bb3519217edcefee42401b27f9057e3a1a06cb093dcf1dd" },
    ],
  },
  {
    n: 5,
    key: "cure",
    ratio: 160,
    title: "Cure",
    body: "The borrower tops up inside the window. The next check comes back no, and the agreement returns to Active without anyone learning the new ratio.",
    publicSees: "Collateral moved. One bit: covered. Status Active.",
    partiesSee: "+0.002 cWBNB, ratio 160%.",
    tone: "tide",
    txs: [
      { label: "top up", hash: "0x0ef9adaea63d1bd4a02835474ddfbf35818b9d5fd5a9660a2cb2dca7977da665" },
      { label: "settle", hash: "0x38de31630a1f7066870545a4614bd491fce455a765a414feebde424856c47058" },
    ],
  },
  {
    n: 6,
    key: "seize",
    ratio: 150.4,
    title: "Seize",
    body: "BNB falls to $470 and nobody tops up. After the window, the lender liquidates. The escrow takes the debt plus the penalty at the feed price and returns the rest, both as encrypted transfers.",
    publicSees: "Status Liquidated. Two transfers, amounts hidden.",
    partiesSee: "Lender gets 0.02234 cWBNB, borrower gets 0.00966 back.",
    tone: "coral",
    txs: [
      { label: "liquidate", hash: "0xc6478cd84499a694c790830f23bcb75af857e32f8f8b5c275563f2442380cff6" },
      { label: "settle", hash: "0x340674f2610e0c062dd3c8061ab1b33e5437c5bcfe68e4e75d41db075289a21b" },
    ],
  },
];

export const ROLES = ["Lender", "Borrower", "Auditor", "Everyone else"] as const;

export const MATRIX: Array<{ field: string; access: [boolean, boolean, boolean, boolean] }> = [
  { field: "Principal and debt", access: [true, true, true, false] },
  { field: "Collateral amount", access: [true, true, true, false] },
  { field: "Open, call and liquidation ratios", access: [true, true, true, false] },
  { field: "Seized and refunded amounts", access: [true, true, true, false] },
  { field: "Status and cure deadline", access: [true, true, true, true] },
  { field: "Result of each check, one bit", access: [true, true, true, true] },
];

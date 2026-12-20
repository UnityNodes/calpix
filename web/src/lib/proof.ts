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
  date: "19 Dec 2026",
  closedAgreement: 1,
  book: [
    ["Principal", "10 cUSDC"],
    ["Fee", "0.10 cUSDC"],
    ["Debt before liquidation", "10.10 cUSDC"],
    ["Collateral before liquidation", "0.032 cWBNB"],
    ["Opening ratio", "174%"],
    ["Call line", "153%"],
    ["Liquidation line", "143%"],
    ["Seized by the lender", "0.022563 cWBNB"],
    ["Returned to the borrower", "0.009437 cWBNB"],
  ] as Array<[string, string]>,
};

export const LEAVES: Leaf[] = [
  {
    n: 1,
    key: "pact",
    title: "Terms",
    body: "The lender writes the terms. Principal, fee, opening ratio, call line and liquidation line are encrypted in the browser before they reach the chain.",
    publicSees: "Who the parties are, which tokens, which price feed, 120 s to top up after a margin call, a 5% penalty.",
    partiesSee: "$10 principal, $0.10 fee, 30-day term. Open at 174%, call at 153%, liquidate at 143%.",
    tone: "peach",
    txs: [{ label: "open", hash: "0x913bf5fc3eaf87a678a2aec6ff9d326b20f30cd6fc88f75b7a31468bcb128e69" }],
  },
  {
    n: 2,
    key: "pledge",
    title: "Collateral",
    body: "The borrower accepts a hash of exactly those terms and posts collateral as a confidential token transfer into the escrow.",
    publicSees: "Collateral moved. Not how much.",
    partiesSee: "0.03 cWBNB pledged.",
    tone: "peach",
    txs: [
      { label: "accept", hash: "0xb8125256203343c79c00eedc612926ff3041dc37ae9c6ec7be37afccc29aec49" },
      { label: "post", hash: "0xad0af21729e80348f0ea6b3dbdc48bbd23d1372bee7fa522455152bc5fe97829" },
    ],
  },
  {
    n: 3,
    key: "draw",
    ratio: 178.2,
    title: "Loan paid",
    body: "The escrow checks the opening ratio on encrypted numbers and pays the principal. A routine check of the call line comes back covered, and that answer stays with the parties.",
    publicSees: "A draw and a check happened. Not their results. Status Active.",
    partiesSee: "$10 cUSDC paid at BNB $600, debt $10.10, ratio 178.2%.",
    tone: "tide",
    txs: [
      { label: "draw", hash: "0x0700825c688ca8de810d1281503d00a80f652e493b5b37566b1f1d756e6daeae" },
      { label: "private check", hash: "0x92bd82c53aaf9c98b0684bb924c5cdee8336f73b130320098fae5756ec93ff23" },
    ],
  },
  {
    n: 4,
    key: "call",
    ratio: 148.5,
    title: "Margin call",
    body: "BNB falls to $500. The lender checks privately, sees the loan below the call line, and publishes that one answer so the contract can act. The borrower now has 120 s to top up.",
    publicSees: "One bit: below the call line. Status MarginCall.",
    partiesSee: "Ratio 148.5%, deadline 120 s away.",
    tone: "coral",
    txs: [
      { label: "check", hash: "0x390eec220c6bb710850e31303e79d85023b2b717b590449743885fb1f935bd53" },
      { label: "publish", hash: "0xc43742ac3d04937131acefcffebcd9e37483b034844ca50538758ebe3a321216" },
      { label: "settle", hash: "0xe43f37c595b18550aeca1f5b1a38678e022d534e377132c0b84c4cce6a0eff5e" },
    ],
  },
  {
    n: 5,
    key: "cure",
    ratio: 158.4,
    title: "Top-up",
    body: "The borrower tops up inside the window, checks privately and publishes the covered answer. The agreement returns to Active without anyone learning the new ratio.",
    publicSees: "Collateral moved. One bit: covered. Status Active.",
    partiesSee: "+0.002 cWBNB, ratio 158.4%.",
    tone: "tide",
    txs: [
      { label: "top up", hash: "0xbc6bee58ad5625c42a818a8146dacfc4e463fd3729dd9a5ddca9fee5f319af69" },
      { label: "publish", hash: "0xccf111197f7f81ef266335e06b5bd7333517e423cdced3e7828100bc40480aba" },
      { label: "settle", hash: "0xfb98fde2053712c829143eea71608348d1d42ee64f3df71d9ed6fc4f4a53fecc" },
    ],
  },
  {
    n: 6,
    key: "seize",
    ratio: 148.9,
    title: "Liquidation",
    body: "BNB falls to $470 and nobody tops up. After the window, the lender liquidates. The escrow takes the debt plus the penalty at the feed price and returns the rest, both as encrypted transfers.",
    publicSees: "Status Liquidated. Two transfers, amounts hidden.",
    partiesSee: "Lender gets 0.022563 cWBNB, borrower gets 0.009437 back.",
    tone: "coral",
    txs: [
      { label: "liquidate", hash: "0xf1cf7b119ad57d7810649fcf6f1a9167275b1d99cd588a53bfaf7bb4f05009b9" },
      { label: "settle", hash: "0x40a931ee15befa9d608ad49c67948a6b96f6ea6fd53f99d65e81849d868295e7" },
    ],
  },
];

export const ROLES = ["Lender, borrower, auditor", "Everyone else"] as const;

export const MATRIX: Array<{ field: string; access: [boolean, boolean] }> = [
  { field: "Principal, fee and debt", access: [true, false] },
  { field: "Collateral amount", access: [true, false] },
  { field: "Open, call and liquidation ratios", access: [true, false] },
  { field: "Seized and refunded amounts", access: [true, false] },
  { field: "Result of a routine check", access: [true, false] },
  { field: "Status of the loan and the top-up deadline", access: [true, true] },
  { field: "The one answer a party publishes to move the status", access: [true, true] },
];

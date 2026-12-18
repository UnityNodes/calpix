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
  date: "18 Dec 2026",
  closedAgreement: 1,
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
    txs: [{ label: "open", hash: "0x0d19d838fb59e0ac02dee1cb49a35e544bdcf53a4994a5a38b47e274592cc1dc" }],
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
      { label: "accept", hash: "0xc2b26f1d4e605ee501b62dc8167660187d56f2c77a3f6d48e320fbc6143fd1a2" },
      { label: "post", hash: "0xa6f574ae14ec3870a56948f67339bc3ee18db9c31c84ee0cfb1aab793a75fd30" },
    ],
  },
  {
    n: 3,
    key: "draw",
    ratio: 180,
    title: "Draw",
    body: "The escrow checks the opening ratio on encrypted numbers and pays the principal. A routine check of the call line comes back covered, and that answer stays with the parties.",
    publicSees: "A draw and a check happened. Not their results. Status Active.",
    partiesSee: "$10 cUSDC paid at BNB $600, ratio 180%.",
    tone: "tide",
    txs: [
      { label: "draw", hash: "0xf1d31801e86959b5d0609e723a66330ce045b5bbf60789c187b51153dc682c07" },
      { label: "sealed check", hash: "0xb99c1fc7526da0d84a6517c7350a65243360497eb64fce3b060986f8e3f99e35" },
    ],
  },
  {
    n: 4,
    key: "call",
    ratio: 150,
    title: "Call",
    body: "BNB falls to $500. The lender checks privately, sees the loan below the call line, and publishes that one answer so the contract can act. The cure window starts.",
    publicSees: "One bit: below the call line. Status MarginCall.",
    partiesSee: "Ratio 150%, deadline 120 s away.",
    tone: "coral",
    txs: [
      { label: "check", hash: "0x7a4829296fda1f2b75e9114dc0f817576fd2d00640a4184e0ff2ee1cc0b5ac8c" },
      { label: "publish", hash: "0xa386d012d2a3f6cbc1e1f511bf6fcd509d8ae0dca91cb65c1c1c73b79030b575" },
      { label: "settle", hash: "0x952c6ab55a9cae359e881e876f0d15e7953654cac561f7eb1142fb2d73ee7764" },
    ],
  },
  {
    n: 5,
    key: "cure",
    ratio: 160,
    title: "Cure",
    body: "The borrower tops up inside the window, checks privately and publishes the covered answer. The agreement returns to Active without anyone learning the new ratio.",
    publicSees: "Collateral moved. One bit: covered. Status Active.",
    partiesSee: "+0.002 cWBNB, ratio 160%.",
    tone: "tide",
    txs: [
      { label: "top up", hash: "0x478830ab60cced796d3b9a1286e97ee3be704f531085938482df325bc6ddf4be" },
      { label: "publish", hash: "0x9ae7266ced642063af81c5c57485cb0b2297fca804b80b6b1be849958c304af1" },
      { label: "settle", hash: "0x0b558aac0cf01021b7d241c560dbee12138737b16bd4233b83bf5f842b268d4f" },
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
      { label: "liquidate", hash: "0x916f363de204317b4cac0589bdc19e7d25246434af9e3f73d5e4eebafa7013c5" },
      { label: "settle", hash: "0xf736a253960af9d3ad84452263e841669ece5b835f9c35c317ce2d7530163c22" },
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
  { field: "Result of a routine check", access: [true, true, true, false] },
  { field: "The one bit a party publishes to move the status", access: [true, true, true, true] },
];

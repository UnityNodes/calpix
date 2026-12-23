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
  date: "23 Dec 2026",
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
    ["Cap on total borrowing", "None"],
  ] as Array<[string, string]>,
};

export const LEAVES: Leaf[] = [
  {
    n: 1,
    key: "pact",
    title: "Terms",
    body: "The lender writes the terms. Principal, fee, opening ratio, call line and liquidation line are encrypted in the browser before they reach the chain.",
    publicSees:
      "Who the parties are, which tokens, which price feed, 120 s to top up after a margin call, a 5% penalty.",
    partiesSee:
      "$10 principal, $0.10 fee, 30-day term. Open at 174%, call at 153%, liquidate at 143%.",
    tone: "peach",
    txs: [
      {
        label: "open",
        hash: "0x044802f768f2dbe294bace6b726ca3591183bf02a941c9527fc5045a7c132257",
      },
    ],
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
      {
        label: "accept",
        hash: "0x2ae1a658e2ad628aa245eda5f3b810c5ccf8821bf70b686f4275ea4757a50cb6",
      },
      {
        label: "post",
        hash: "0x04b507a76a6dd9ba022ca333037197a98105399c429a147f6e1174f3143706ba",
      },
    ],
  },
  {
    n: 3,
    key: "draw",
    ratio: 178.2,
    title: "Loan paid",
    body: "The escrow checks the opening ratio on encrypted numbers and pays the principal. A routine check of the call line comes back covered, and that answer stays with the parties.",
    publicSees:
      "A draw and a check happened. Not their results. Status Active.",
    partiesSee: "$10 cUSDC paid at BNB $600, debt $10.10, ratio 178.2%.",
    tone: "tide",
    txs: [
      {
        label: "draw",
        hash: "0x85a145b52c05cb54371871b1e5c3fcbed68ebea648e711fa48a088fa4b91040a",
      },
      {
        label: "private check",
        hash: "0xdc5f69e6f1fe7b61f874706ccf7eadd66b2d148f50debbd9916f5d5ba044aa19",
      },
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
      {
        label: "check",
        hash: "0xe577398d1073c4e6d9848cfce291abd5fef0dde73aaaf5be83d41be1e20ead0d",
      },
      {
        label: "publish",
        hash: "0x097059d156ef16271feba2f3e37e29e3a24be5c3f0506d39f4737756341ae8c0",
      },
      {
        label: "settle",
        hash: "0x7803ebc6ccf37bc48d9f0a00e59fcad976dc9199d882b782973d6e52772ee4a9",
      },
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
      {
        label: "top up",
        hash: "0xc0fb13220b19c20c918bc69cb12f506e30ab6f2e8d8a89a0f1a931fa7fc36606",
      },
      {
        label: "publish",
        hash: "0xb5e174305bd1c90187d93292c79dee92cbbe1d0f35e4b0dd4192ed61e5f2c87d",
      },
      {
        label: "settle",
        hash: "0x65d6ffdd5c41fa5331bc791eba965207214ae772af34e73a93cf9130ee7b58db",
      },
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
      {
        label: "liquidate",
        hash: "0x032361f5c34db44eb77e4ecbbe80e6ed81b648df223fbffdc5959b1210959d25",
      },
      {
        label: "settle",
        hash: "0xf72a6473dc379dd335f07843cc9604894601b117b2f1938753efd27ca8cb81da",
      },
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
  {
    field: "The one answer a party publishes to move the status",
    access: [true, true],
  },
];

export const COVENANT = {
  date: "23 Dec 2026",
  precedent: {
    quote:
      "limits its own borrowing to 1x NAV ... does not provide financials to lenders because there was a prior incident in which they gave their balance sheet to BlockFi, who used information gleaned from the financial document to decipher 3AC's trading strategies and copied them.",
    who: "Three Arrows Capital to Voyager, February 2022",
    after:
      "Voyager lent without any way to check that limit. The same report lists more than twenty other lenders to 3AC.",
    source: "Voyager special committee report, Exhibit A, p. 38",
    url: "https://cases.stretto.com/public/x193/11753/PLEADINGS/1175302142380000000066.pdf",
  },
  agreements: [3, 4, 5],
  steps: [
    {
      title: "Lender A lends $5 with a cap of $8",
      alert: false,
      lenderLearns: "Its routine check says covered. Nothing is published.",
      borrowerKnows: "Total borrowing $5 of $8.",
      txs: [
        {
          label: "open",
          hash: "0x20fad62734783c6a9eb600b72f0c6659d9383f0895b2b2ff9deaf87badb3cead",
        },
        {
          label: "draw",
          hash: "0xd312e2592e889dcbe70e0fe395e755784c889223a378510de94ecf015641bde5",
        },
        {
          label: "private check",
          hash: "0xd8cec0e31af4762d2a3f8d0f9cbf518d2a7369d8dcda1d8b14732d2c4b544d2a",
        },
      ],
    },
    {
      title: "Lender B lends $5",
      alert: false,
      lenderLearns:
        "Nothing. A can see that the borrower drew on another agreement, not how much.",
      borrowerKnows: "Total borrowing $10. Neither lender can decrypt it.",
      txs: [
        {
          label: "open",
          hash: "0x65e92b571f40c8d2df3786d2f8f240f5cf1b1d0e04765af0e78717d3716f0024",
        },
        {
          label: "draw",
          hash: "0x386143a997398c162b9d3bf27de560e5d1ad6d0f096f1137b4bb782ece4fdf8a",
        },
      ],
    },
    {
      title: "A's next check comes back short",
      alert: true,
      lenderLearns:
        "One bit: short, although A's own collateral stands at 240%. The loan goes into a margin call.",
      borrowerKnows: "$10 against a cap of $8.",
      txs: [
        {
          label: "check",
          hash: "0x4324f55d617bbfd65f520186faf6dafd9d1bbd53f23ceb5342247b27d5c31ada",
        },
        {
          label: "publish",
          hash: "0x03e6c8d21f6bdf01b124b847d54fce5b576f3f9eea51adc77eb9dee04ee5a47d",
        },
        {
          label: "settle",
          hash: "0x0244d5e5bf90fd4f5ece347cd75802b7f5e469e4651be0719c9854a64ef9c133",
        },
      ],
    },
    {
      title: "A second loan from A is not paid out",
      alert: true,
      lenderLearns:
        "The draw paid nothing: its debt on the new agreement is zero.",
      borrowerKnows: "$10 plus $1 would pass $8.",
      txs: [
        {
          label: "open",
          hash: "0xe4fc3387d496bc69f82ce643bc508b470a36c2c1d34e47c23634005ea40e4c50",
        },
        {
          label: "draw",
          hash: "0x71790c36ce28107ee68ace3a386e3f0cbdba0d13b8b33c4e60bc1b0825f0aaff",
        },
      ],
    },
    {
      title: "The borrower repays $3 to B",
      alert: false,
      lenderLearns:
        "One bit: covered. The margin call ends. A never learns how much was repaid.",
      borrowerKnows: "Total borrowing $7 of $8.",
      txs: [
        {
          label: "repay",
          hash: "0x0df6a61f4c0617dd1c522dbe97ace6c23f630c769926a5d490e29ee447261255",
        },
        {
          label: "check",
          hash: "0xc6e8d5ff2888194aff2945e7837c3ff0c7416f05363fe9767ffed9b2caacc691",
        },
        {
          label: "publish",
          hash: "0xc101dcbf0dd783a1b275659e60183f5720e5011e357bc6f1a9c63354f155296c",
        },
        {
          label: "settle",
          hash: "0x8a0b2e8ce3969473389581d95047cd761df08df14b93d92437d86c4dfd91c464",
        },
      ],
    },
  ] as Array<{
    title: string;
    alert: boolean;
    lenderLearns: string;
    borrowerKnows: string;
    txs: Array<{ label: string; hash: `0x${string}` }>;
  }>,
};

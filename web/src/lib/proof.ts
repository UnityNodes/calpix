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
  date: "20 Dec 2026",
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
        hash: "0x1c1628707268972e617ded7cce414e1e5842a9e3a85498e51d39fd24c043ed72",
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
        hash: "0x0a3946529eaac66b5bbaa6ed68b35abd23257fee9c42efdb46e923def7aa183c",
      },
      {
        label: "post",
        hash: "0x01ebffe910afeda35783f7d238b0862adbe9c5f06e1f2bf70a09e57849cdc713",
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
        hash: "0xe008a643ac83be5342aad43e735c76b575e6f155a7d05a2498c5dd8ccbdb12eb",
      },
      {
        label: "private check",
        hash: "0x36477543c132f8e130aaee4eacd3fa5158083d1113bb41ac53ef5b61e4a3b8c2",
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
        hash: "0x7139b0d997ed5a93b82c573a4d752e9d396315908b591beb00821188557fdc8f",
      },
      {
        label: "publish",
        hash: "0x8986d4a34f8f44f89ec90a64aaccd52947bc705700084ceb7e3f9a3aad2f2381",
      },
      {
        label: "settle",
        hash: "0x709606443c6fc955c9ba13d6c5374df997cd499dd09ee648e33ea4bbeea3032c",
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
        hash: "0x61eb0223aeb600c3467a7476b45f618dc339a95a14efbc913dea41018e33dcfb",
      },
      {
        label: "publish",
        hash: "0x37f86e6219e0b7a7a3ac2d5dc801e5c0a4476fa80fc34a80eaf7af030d0f5203",
      },
      {
        label: "settle",
        hash: "0x92726e883e1425195bcd13466cd23cc7abd43a1313b93d868ec1ae9183276b68",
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
        hash: "0xfadadf4dcc5e9263688d712632b58c4e7d7e9fed16cbd0ab5b8be7066b28b34a",
      },
      {
        label: "settle",
        hash: "0x0ad33b304194b196e81090236e112d1d4e33a76f16da5f2bd3d9eb4c87f333c2",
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
  date: "20 Dec 2026",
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
          hash: "0xf0724c726bd5cffa9083d20ddc632856e04454b08fb9982b6407a366586d00bc",
        },
        {
          label: "draw",
          hash: "0xa1239cc579d840d7896f9b1cd3fb6c81fcdeb3db02bf972b67f3124ea784b2fc",
        },
        {
          label: "private check",
          hash: "0x071aa740c46cd2d30e01784073de7044cc42ac82a290950a489e08b2a50cc9b5",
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
          hash: "0x2696509af2b34763bdfced61ff516082614c565011c033798e6ef87436346143",
        },
        {
          label: "draw",
          hash: "0x2f6a4c7095580b8c6de9d72ab73d059b9f89d3b5c4649d4dc3197ce1df965f01",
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
          hash: "0xd0290e210b4f392d8202e3906667b7c6617dffbfb0b6ab69eec606df8001aa16",
        },
        {
          label: "publish",
          hash: "0x7aa36fda9c6bd515f117ce59fc26e589aa12190e2d93054f3586251585f52f8f",
        },
        {
          label: "settle",
          hash: "0xa6feefd2cf76d27d6060ce2520e6b3f90375ffb806cc6104c171b332bf97b7d6",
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
          hash: "0xb96b38a296e05ff26ac3989c8f09071225478f1bbfd11fdf05bde9cab6e04848",
        },
        {
          label: "draw",
          hash: "0x2ff28b1821ed6178395c95b5ecff6cf532ba65fcf074463d4d55cea10401e5b6",
        },
      ],
    },
    {
      title: "The borrower repays $3 to B",
      alert: false,
      lenderLearns:
        "One bit: covered. The margin call ends. A never learns who was repaid or how much.",
      borrowerKnows: "Total borrowing $7 of $8.",
      txs: [
        {
          label: "repay",
          hash: "0x279bd5ecfb752c6339c2da6977178af19c97d0e8f5d66cadb127e1a9815dd02d",
        },
        {
          label: "check",
          hash: "0x417cb0e93caec8c35639e47c02e921c06ea4924e1def7bd551c6f8983ff38c91",
        },
        {
          label: "publish",
          hash: "0xf73f99115ed4aa24b58540218b2a6df5aeda4a970853fee1e7ac9628100227a4",
        },
        {
          label: "settle",
          hash: "0x7f96853e8ce35d11910c22aa893bed83772b1cb1451286214a3f86fb512d7448",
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

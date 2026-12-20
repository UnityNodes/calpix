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
        hash: "0xf86a7be514aaf8e6654599c9a6f7b236b5686aa5dbae056abaa6d7d80bf388ea",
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
        hash: "0x02f8bef9764097581aa74af342d47d718ec8aedae1c1cdd4d7ab8c54ccfa10cd",
      },
      {
        label: "post",
        hash: "0xcebb574541734e4c8ff58c2c27008e0894a4c949b14cd2d6fffb1c4c6878dca1",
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
        hash: "0xd0258cd58fc6373f8159269c0772e34137c526b1e0fce2ae1d788d983bd4c3bd",
      },
      {
        label: "private check",
        hash: "0x500cd861da64efe46fd364ac54b5c786a867d8cd2827d4c49e7ad5ac48665c88",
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
        hash: "0x5ff8f105b0a0fdeea63d05e8395dcd56b74cec479477ace255efdf62df05d36c",
      },
      {
        label: "publish",
        hash: "0x4e9e8e5e3b45163fde0b6451b768ec2b62aa42d991c5d9bf071d8ea8ffd62b72",
      },
      {
        label: "settle",
        hash: "0x348e7240867e17135aad4017a5188daf7ebc1eb32b1af76a02d2236785d12c6f",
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
        hash: "0xf815f5860aad8656387fe1830c4141834b7e9509e226022ebfe2157bd41efcf3",
      },
      {
        label: "publish",
        hash: "0x00c5af6185186d648f43ca0cc02039d7f1f90c16025ee59a7d0e117e142b1cb6",
      },
      {
        label: "settle",
        hash: "0xa849649509874c193f982ecb50d374da8b158bb6f3dc34b0a6fde2580164f7dd",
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
        hash: "0x20cc53b1a685a4930f28ba58d718ed3da851c053ad0af1e21555a9a3432caa78",
      },
      {
        label: "settle",
        hash: "0xe8c139dc13535f5ad754b9dc141e109f66f8237741c839e450cbf1a5dc0397fe",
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
          hash: "0x1864b065c229698bf47e3809d1edbd2cdeab90e5b1150bf3d6bccac98468e5ee",
        },
        {
          label: "draw",
          hash: "0x3406dd8721f5c57cf572745eb7c7923f66b764bffad4fcde3aebceac7ee5a34f",
        },
        {
          label: "private check",
          hash: "0xf73f133bacce2a2777618665534152ad627c146b6dfb19f1b24b12ae5edd835e",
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
          hash: "0xdc1e02566e5470fcc40f904f6300161e046895931debf23a14753ca0cab7409e",
        },
        {
          label: "draw",
          hash: "0xc980c57781a82744865f8a85a3f72a6071cd7bdd48057615c554b776d5a4236d",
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
          hash: "0xfc73e0691251aacad7c787c975d67db0ca1df5f5b274dfe4a6e820620bbe1d9b",
        },
        {
          label: "publish",
          hash: "0x505334b3a4074a3809f986613c9ca5d0f131f641f996e3903f77f7e2a0d8c72c",
        },
        {
          label: "settle",
          hash: "0x4de06fea1deb2c98828b03b6451454dec02afc5e3272d2cb99465f8770253ff9",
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
          hash: "0xcb4674a30a1faf284869c2dda25bb43ac41b465030ca1f04caeef9824264cb80",
        },
        {
          label: "draw",
          hash: "0x8b4a0a8dadc1d5a7236b06877e04ddb18090ec35e6d676003a5328f93bb70d26",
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
          hash: "0x10d1da10fba9874ed8bc12c4af5cfea313fadc6cf93c6ed1106c3eb260946570",
        },
        {
          label: "check",
          hash: "0x41079052f85d0ee938f08cb153ff517068bf6056c5c54372b42847e255f0bfb1",
        },
        {
          label: "publish",
          hash: "0xd016c8c7008f0ef5fdff2f8c02530b4f4dfa6ab6fc2f64d54f052a680cc5bfe6",
        },
        {
          label: "settle",
          hash: "0x372eff007c67aee7982d7b795c0c357ae5b1b6cbbe1ea672fda5ffa72ade01bb",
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

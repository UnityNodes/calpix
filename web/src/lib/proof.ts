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
  date: "27 Dec 2026",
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
        hash: "0xf7848c42793341fd082931f30a2386104482351cee3eae3add3ff53020d53226",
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
        hash: "0x5019d528ec8e6ae7ecaa81c77c9559cc3fa291b34fd3c937a60c707c9f8d6b12",
      },
      {
        label: "post",
        hash: "0x434af35cecc77da02a19a4644269d7174b16a4fefa53e97c80178fa0fc0078de",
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
        hash: "0xb5f4f94be74282a1d922f89345acd5172e46c4c642caf1f9be2678b190336218",
      },
      {
        label: "private check",
        hash: "0x6998f4d1b251d33edd3d1c24aea3d6bc65600f94624c7532fe7e8df3d0e3833a",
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
        hash: "0x404f7f6131817e5e2f7e48ce470af1f5175bf05d28dd520615196f28847cdb3d",
      },
      {
        label: "publish",
        hash: "0x1d6771bca04f7263e1fc99a830759354f0d68e8dead65868c2fc85c490a4807a",
      },
      {
        label: "settle",
        hash: "0x4e092d7189cf6312d40a749a9a9b1f65dfc5e982e69fc4dea2de074364f89c1e",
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
        hash: "0xbf1abbed78792e6fa0e8a8fa9608e06b8efea561435721e78ecc17ff32c3fa1f",
      },
      {
        label: "publish",
        hash: "0x7efa6b5bd8a1ac410a180b544ad6017b10d7fc13663fad047f3240a72949f63f",
      },
      {
        label: "settle",
        hash: "0x8067aa56c339b003d0e6071f00ba68d386111d1e6db27842f15f598682c177e1",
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
        hash: "0x164c62ba2c6e6842430244bc84e1f138928144f5e6c1a9bce0c7243fb8605098",
      },
      {
        label: "settle",
        hash: "0x1e27cd6bdad6fb46ed6c5dab832c969bd518e593cd3e5de2dd0b7c960875cad5",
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
  date: "27 Dec 2026",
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
          hash: "0x78798d5a53410771e8b389b9526f324476b62f8485f117b104d8d0fecf0c8037",
        },
        {
          label: "draw",
          hash: "0x934c2cb5ec1be25410594ab4d6144e058e61f069de85005522654a1ff0daf3db",
        },
        {
          label: "private check",
          hash: "0xf4bb4bc0d8d112ad261951ddf237f28dfe1dcf9bf5ca01a9c2e67cbae9a055c8",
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
          hash: "0x763a65a072720fed69e6cc86b03ba6e246245bcc0279b59057b7e771a8bd77a9",
        },
        {
          label: "draw",
          hash: "0x96bca5e55df33ab4cb7574cad70896238b925171d1551167e5c764b740453b69",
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
          hash: "0x13ac18918e0515835d272116540af1d193a30d5b51e95873eeffdabacd9d8de8",
        },
        {
          label: "publish",
          hash: "0x4f73a3187da7da4baaaddab8a681a2e5ec8a7a0754e2387a93bcad0c0c05f760",
        },
        {
          label: "settle",
          hash: "0x7ea4494aa957b2f490757fd5e2aadcd3ef7c81eaec228be60f13e276e2dc7024",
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
          hash: "0x539393bcc4899c07203404a6c269962c9604ce252ed999b809b44bd81ffa3197",
        },
        {
          label: "draw",
          hash: "0x15f9c52b42a0f8d01d7c9126678cb7de7cc9c32609e2e9790e22e9f8d62aea86",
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
          hash: "0x83ae3ccb5005141745314448eb3b679e7c305e70c9b5c6ccd3e92145732d1f4b",
        },
        {
          label: "check",
          hash: "0xe071085675a860a025215b16d69ebf3d7057ef155c062b295739aaac912f2e7c",
        },
        {
          label: "publish",
          hash: "0xd3ad5182b0b57595b9165510a4bca3562f22c8b6dbc27061dbfa301e9e72361b",
        },
        {
          label: "settle",
          hash: "0x06a762c265852b408061a26422b0467b9a1acde5a9ae1cd0abf8e68ef08c7348",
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

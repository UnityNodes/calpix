# Calpix

[![ci](https://github.com/UnityNodes/calpix/actions/workflows/ci.yml/badge.svg)](https://github.com/UnityNodes/calpix/actions/workflows/ci.yml)

Tri-party collateral without the tri-party agent: the contract holds the collateral and runs the margin rules, and nobody outside the loan, the contract's operator included, can read the book. Built on the Zama Protocol (FHE) on BNB Chain.

A lender and a borrower open one agreement. Principal, collateral, debt and the three ratio lines are encrypted end to end. The contract enforces the opening ratio, opens a margin call with a cure window, and liquidates only what covers the debt plus the penalty, all on ciphertexts. The chain learns one bit, and only when the status has to move.

A lender can also cap what the borrower owes to all Calpix lenders together. It learns whether the cap holds, and nothing about the other loans. No custodian can run that check, because none sees every lender's loan.

- App: https://calpix.unitynodes.com/app
- Site: https://calpix.unitynodes.com
- Contract on BSC testnet: [`0x80b780C5964e282Cf39db2Ede3c3D5c453f1B074`](https://testnet.bscscan.com/address/0x80b780C5964e282Cf39db2Ede3c3D5c453f1B074)
- Privacy model and threats: [PRIVACY.md](./PRIVACY.md)

## Judge's path, two minutes, no wallet

1. Open [agreement #2](https://calpix.unitynodes.com/app/a/2). The page shows what anyone can see: the parties, the tokens, the status Liquidated. Every amount is a locked ciphertext.
2. Scroll to "What the chain saw". It lists every event of that loan, 24 of them, with what each one revealed, and links each to BscScan. Open any of them and look for an amount; there is none.
3. On the same page press "No wallet? Show what the lender reads". It shows the numbers behind the ciphertexts, as recorded by the script that ran the loan: $10 principal, lines at 174 / 153 / 143%, 0.022563 cWBNB seized. A party's wallet decrypts the same values.
4. Open the [landing](https://calpix.unitynodes.com) section "One loan, six steps" and switch between "As a block explorer" and "As lender or borrower" to see each step both ways.
5. Open [agreement #3](https://calpix.unitynodes.com/app/a/3) and the landing section "Two lenders, one answer". Lender A capped the borrower's total borrowing at $8; when the borrower took $5 more from lender B, A's loan went into a margin call with its collateral at 240%, and returned to Active after the borrower repaid $3 to B. The timeline of #3 shows the two bits and no amounts.
6. To act yourself, connect a wallet on BSC testnet at [/app](https://calpix.unitynodes.com/app). "New agreement" with the demo feed creates a price feed that you own, so you can move the price and trigger a margin call in a minute.

## Judging criteria and where the evidence is

| Criterion | Evidence |
|---|---|
| Use case | [Who it is for](#who-it-is-for), [Why this needs FHE](#why-this-needs-fhe), [A cap on total borrowing](#a-cap-on-total-borrowing): a check across lenders that no custodian can run |
| Confidentiality design | [PRIVACY.md](./PRIVACY.md): 14 threats, each with a test; `test_probe_publishedBitsBracketTheCallPrice` against `test_probe_sealedBitsLeaveTheCallPriceUnknown` |
| Functionality | 84 tests in CI; five agreements run end to end on BSC testnet through Zama's relayer and KMS, logs in [`deployments/`](./deployments) |
| UX | [calpix.unitynodes.com/app](https://calpix.unitynodes.com/app); agreement pages readable without a wallet, with a public timeline |
| Mainnet readiness | [Path to mainnet](#path-to-mainnet), [Cost](#cost), [Known limits](#known-limits), [`docs/slither.txt`](./docs/slither.txt), [SECURITY.md](./SECURITY.md) |

## Who it is for

Desks that lend to each other against crypto collateral: market makers, funds, credit desks.

Today these loans run off-chain. A custodian or a tri-party agent holds the collateral and people check the ratio, so the rule is as good as the agent. The loans stay off public chains for one reason: there, every amount, every ratio and the exact liquidation price would be visible, and a large position becomes a target. That is a reason these desks do not use a contract, not a pain they feel today.

Calpix removes that reason. The contract holds the collateral and enforces the rule, and only the parties, and an auditor the borrower accepts, can read the numbers. We have not interviewed a desk; the claim that they would move is ours.

Who would buy it, by name of the kind of firm. None of these is a customer or a partner; they show the market exists and how it works today.

- Custodians that run tri-party collateral, such as Ceffu. Its [Collateral Management](https://www.ceffu.com/blog/Introducing-Ceffu-Collateral-Management-Secure-Infrastructure-for-Institutional-Digital-Asset-Lending) product keeps a borrower's collateral in a segregated wallet for a bilateral loan and moves it on instructions under the loan terms. The rule is enforced by the custodian. Calpix is the same arrangement with the rule enforced by a contract and the numbers still private.
- Credit desks that lend against crypto, such as Two Prime. One of its facilities to a listed borrower, as [reported from the borrower's filing](https://cryptoslate.com/?p=547629), opens at 174% collateral, calls at 153%, liquidates at 143% and gives 12 hours to add collateral. We use those terms as the template: the three lines are the defaults in the Calpix form. They are public only because the borrower is a listed company and had to file them; on a public chain every borrower's lines would be readable live, next to the collateral.
- Their borrowers: market makers and treasuries that pledge inventory and do not want size or distance to a call visible.

## Why this needs FHE

Would the loan break if the data were public? Yes. A public call line and liquidation line tell every trader the price at which a known desk becomes a forced seller, and how much it will sell. That is why bilateral loans are not on public chains today.

- A custodian or a TEE hides the numbers by holding them. One operator sees the book and can move the collateral. FHE does not remove trust either: it moves it to Zama's KMS threshold committee, which can decrypt only if a threshold colludes, and which never holds the collateral.
- Zero-knowledge proofs could do the checks: both parties know the book, so either could prove "the ratio is under the line at this price" against a commitment. What they do not give is the rest. Someone has to be online to produce each proof, the balances have to live somewhere as hidden amounts, and the seized and refunded amounts must be paid out in those hidden amounts. Here the contract does all of that itself on confidential ERC-7984 balances, with no prover and no operator.
- With FHE the contract holds the book as ciphertexts and computes on it itself: the opening test, every check, the seized and refunded amounts. Nobody is asked to reveal or prove anything, and the only output is the one bit that moves the status.

## How one agreement runs

| Step | Who | What happens on chain |
|---|---|---|
| Open | lender | Terms are encrypted in the browser: principal, a flat fee, opening ratio, call line, liquidation line. Public terms: tokens, price feed, cure window, term, oldest price accepted, penalty. The contract clamps the lines so that call ≤ open and liquidation ≤ call, and the fee so that it is at most the principal. |
| Accept, pledge | borrower | Accepts a hash of exactly those terms, so nothing can be swapped after the borrower read them, and posts collateral as a confidential ERC-7984 transfer. |
| Draw | borrower | The contract compares collateral × price with (principal + fee) × opening ratio on ciphertexts and pays the principal, or zero if short. Outsiders cannot tell which. The fee is added to the debt only if something was paid. |
| Check | lender or borrower | The contract computes "below the line?" as an encrypted bit that only the parties and the auditor can read. If nothing needs to change, it stays sealed and expires in 15 minutes. |
| Publish, settle | lender or borrower | When the bit must move the status, a party publishes it. Zama's KMS decrypts it, the signed result is checked on chain, and the status changes: margin call with a cure window, cure, or liquidatable. Below the liquidation line there is no window. |
| Liquidate | lender | The contract rechecks "still short?" at that moment, then seizes min(collateral, debt × (1 + penalty) / price) and returns the rest to the borrower, both as encrypted transfers. |
| Repay, close | borrower | Repays any amount; once the encrypted debt is zero, the collateral comes back. After the due date an unpaid loan counts as short whatever the price. |

A top-up of zero looks like any other top-up on chain, so a change to collateral or debt does not cancel a pending check; a fresh check after a real top-up restores the status. A published result expires after an hour and cannot be replayed. While a seizure is being settled the borrower's book is frozen.

## What is encrypted and who can decrypt it

| Value | Type | Lender | Borrower | Auditor | Everyone else |
|---|---|---|---|---|---|
| Principal | `euint64` | yes | yes | yes | no |
| Fee | `euint64` | yes | yes | yes | no |
| Collateral held | `euint64` | yes | yes | yes | no |
| Debt outstanding | `euint64` | yes | yes | yes | no |
| Opening, call and liquidation ratios | `euint64` | yes | yes | yes | no |
| Seized and refunded amounts | `euint64` | yes | yes | yes | no |
| Result of a routine check | `ebool` | yes | yes | yes | no |
| A result a party publishes to move the status | `ebool`, then public | yes | yes | yes | yes |

Decryption rights are set with `FHE.allow` on every new value. The auditor is proposed by the lender, accepted by the borrower, has an expiry, and can be removed by either party; a removed or expired auditor gets no access to values created after that. Nobody else, including the deployer, has a decryption path.

Public by design: the two addresses, the tokens, the price feed, the cure window, the term and due date, the oldest price accepted, the penalty, the status, the cure deadline, and the fact that a transaction happened. Wrapping a public token into its confidential form is also public; see [PRIVACY.md](./PRIVACY.md), threat 11.

## A cap on total borrowing

Each lender in a bilateral market sees only its own loan. A borrower can pledge well to every lender and still owe far more in total than any of them would accept. Off-chain there is no fix that keeps the loans private, because whoever adds up the loans sees all of them.

In Calpix the contract already holds every loan as ciphertext, so it can add them up without anyone reading them. A lender puts an encrypted cap in its terms: the most this borrower may owe, in this loan token, to all Calpix lenders together. The borrower reads the cap before accepting. From then on:

- A draw that would take the total over the cap pays zero, the same silent refusal as a draw without enough collateral.
- A check reports the loan short while the total is over the cap, even if the collateral is ample. The same margin call, cure window and liquidation follow. More collateral does not cure it; repaying any lender does.
- The lender learns one bit per check. It never gets the total, the other lenders or their amounts. Outsiders see the usual status bit and cannot tell a cap breach from a price move.

"No cap" is an encrypted maximum value, so whether a loan has a cap is itself hidden. The limits are stated in [PRIVACY.md](./PRIVACY.md), threat 14: the cap counts only Calpix loans in the same token from the same borrower address, and a lender that checks often can narrow down the borrower's other loans.

This is the promise Three Arrows Capital made to Voyager in 2022. Voyager's special committee report records that 3AC said it "limits its own borrowing to 1x NAV" and "does not provide financials to lenders because there was a prior incident in which they gave their balance sheet to BlockFi, who used information gleaned from the financial document to decipher 3AC's trading strategies and copied them" ([report](https://cases.stretto.com/public/x193/11753/PLEADINGS/1175302142380000000066.pdf), Exhibit A, p. 38 of 70). Voyager lent without seeing that limit. The same report lists more than twenty other lenders to 3AC (section 9). The borrower offered a cap on its total borrowing and gave privacy as the reason it could not prove it. A Calpix cap is that promise, checked by the contract, with no balance sheet shown to anyone.

It would only have caught loans held in the same contract; 3AC borrowed off chain and mostly unsecured. No lender has told us it would use this. That part is our assumption.

## Why checks are sealed

If every check published its bit, anyone could line up the bits against the public price and find the liquidation price. The test `test_probe_publishedBitsBracketTheCallPrice` does exactly that: 31 published checks between $700 and $400 pin the call price to within $10. With sealed checks, `test_probe_sealedBitsLeaveTheCallPriceUnknown` runs the same 31 checks and learns nothing, and `test_sealedCheck_publicTranscriptIsTheSameWhetherCoveredOrShort` shows that the events of a sealed check look the same whether the loan is covered or short.

What still leaks is the moment the status moves: when a margin call opens, the world learns the loan was under its call line at that price. That is the one bit the contract needs to enforce anything. Several moves on an unchanged book narrow the call price; the sizes stay hidden. The details are in [PRIVACY.md](./PRIVACY.md).

## Live on BSC testnet

| Contract | Address |
|---|---|
| CalpixEscrow | [`0x80b780C5964e282Cf39db2Ede3c3D5c453f1B074`](https://testnet.bscscan.com/address/0x80b780C5964e282Cf39db2Ede3c3D5c453f1B074) |
| ConfidentialWBNB (cWBNB, ERC-7984 wrapper over WBNB) | [`0x3E20Aa224A3d17317B5D81f669CA7387D2fb4730`](https://testnet.bscscan.com/address/0x3E20Aa224A3d17317B5D81f669CA7387D2fb4730) |
| Zama cUSDCMock, the debt token | [`0xbD875FBC6048461f703691793049Da082CeF9e78`](https://testnet.bscscan.com/address/0xbD875FBC6048461f703691793049Da082CeF9e78) |
| Chainlink BNB/USD | [`0x2514895c72f50D8bd4B4F9b1110F0D6bD2c97526`](https://testnet.bscscan.com/address/0x2514895c72f50D8bd4B4F9b1110F0D6bD2c97526) |
| DemoFeeds, gives each user a price feed they own, for the demo | [`0x1a162E281d63c00e1dD6E96EF7B0Bd860680c55B`](https://testnet.bscscan.com/address/0x1a162E281d63c00e1dD6E96EF7B0Bd860680c55B) |

The source of both contracts is verified on Sourcify: [CalpixEscrow](https://repo.sourcify.dev/97/0x80b780C5964e282Cf39db2Ede3c3D5c453f1B074), [DemoFeeds](https://repo.sourcify.dev/97/0x1a162E281d63c00e1dD6E96EF7B0Bd860680c55B).

The agreements below ran through the real Zama relayer and KMS on 2026-12-20. Full logs: [`deployments/e2e-bsc-testnet-2026-12-20-v4.log`](./deployments/e2e-bsc-testnet-2026-12-20-v4.log), [`deployments/e2e-liquidation-bsc-testnet-2026-12-20-v4.log`](./deployments/e2e-liquidation-bsc-testnet-2026-12-20-v4.log), [`deployments/e2e-covenant-bsc-testnet-2026-12-20-v4.log`](./deployments/e2e-covenant-bsc-testnet-2026-12-20-v4.log). Earlier versions of the contract and their runs are listed in [`deployments/bsc-testnet.json`](./deployments/bsc-testnet.json).

**Agreement #1, repaid and closed.** $5 and a $0.05 fee against 0.03 cWBNB on Chainlink. A routine check stays sealed and the status stays Active; the borrower repays $5.05; close returns the collateral.
[open](https://testnet.bscscan.com/tx/0x526430e29ff103bee1d28f0a8a8a0272743b61b8a84017d026ef1eb6452cbc14) ·
[accept](https://testnet.bscscan.com/tx/0xe086f6997ecc4fafa69db83ac0a94442c4d28bef7e10fa9dc14453bf69080c71) ·
[collateral](https://testnet.bscscan.com/tx/0x44bb26183f353dab5a71b4ed6ed77e3f6aa8e5ccfe9ed2b71a6a7de3d35b3ef3) ·
[draw](https://testnet.bscscan.com/tx/0x5e34a4cbcd89161d7edeb9b4fa5f2920df22e3f37054db13cd97ca01e4b714bc) ·
[private check](https://testnet.bscscan.com/tx/0x673ea561e79c7ba9348159d7fc14d8d3a9a9b4e30a853031700a6ec1a72a0077) ·
[repay](https://testnet.bscscan.com/tx/0x2bc14d5f0bf097f64b18103187f0cdfb68feaab4a9171e8bff652abebd41c19c) ·
[close](https://testnet.bscscan.com/tx/0xa9c70ded413f1353e1bbc7ba762af59d776bde2000a680ad3ae7c160bb6297e5) ·
[settle](https://testnet.bscscan.com/tx/0x91b1ba68182174109536d9cd929a77ff04e38618c9c5347ea618d79dd1432f34)

**Agreement #2, a dodge that fails, margin call, cure, liquidation.** $10 and a $0.10 fee against 0.03 cWBNB at $600 with a 120-second cure window, on a demo feed. Ratios are collateral value over the debt of $10.10.

| Step | Price | Ratio (parties only) | Public bit | Transactions |
|---|---|---|---|---|
| Draw, routine check | $600 | 178.2% | none | [draw](https://testnet.bscscan.com/tx/0xe008a643ac83be5342aad43e735c76b575e6f155a7d05a2498c5dd8ccbdb12eb), [private check](https://testnet.bscscan.com/tx/0x36477543c132f8e130aaee4eacd3fa5158083d1113bb41ac53ef5b61e4a3b8c2) |
| Borrower posts zero twice to erase the check; margin call lands anyway | $500 | 148.5% | short | [check](https://testnet.bscscan.com/tx/0x7139b0d997ed5a93b82c573a4d752e9d396315908b591beb00821188557fdc8f), [zero top-up](https://testnet.bscscan.com/tx/0xd557252e2444496d86006c2398cced4ba87612a399f004364f6059e04eeb83d1), [publish](https://testnet.bscscan.com/tx/0x8986d4a34f8f44f89ec90a64aaccd52947bc705700084ceb7e3f9a3aad2f2381), [zero top-up](https://testnet.bscscan.com/tx/0x8c540227c64e2fa7fd330652f030ba2c5a6ff7f07d45b876c1d20c7b568bb499), [settle](https://testnet.bscscan.com/tx/0x709606443c6fc955c9ba13d6c5374df997cd499dd09ee648e33ea4bbeea3032c) |
| Top-up, cure | $500 | 158.4% | covered | [top-up](https://testnet.bscscan.com/tx/0x61eb0223aeb600c3467a7476b45f618dc339a95a14efbc913dea41018e33dcfb), [check](https://testnet.bscscan.com/tx/0x11714490d307f1062e94df48d7829de67e5799f3b4a60bcbe98e52a504bf2a65), [publish](https://testnet.bscscan.com/tx/0x37f86e6219e0b7a7a3ac2d5dc801e5c0a4476fa80fc34a80eaf7af030d0f5203), [settle](https://testnet.bscscan.com/tx/0x92726e883e1425195bcd13466cd23cc7abd43a1313b93d868ec1ae9183276b68) |
| Second call | $470 | 148.9% | short | [check](https://testnet.bscscan.com/tx/0xe62d74b61079c2ac9434c7cc2de72d4199d58d2be88ec9d59237cdb9dc7ac8e0), [publish](https://testnet.bscscan.com/tx/0xb4977c51d0bb6b443997f7d22c2c1a342b2013a2a06dcbe5402fe349c062126e), [settle](https://testnet.bscscan.com/tx/0x809bf4608a16f315a5a5ed77476021e95f7108bbe37fcb4f0d822cab504b788f) |
| Window closed | $470 | 148.9% | short | [check](https://testnet.bscscan.com/tx/0x6702e8910d499fe65c9d5c261e2c012a28f902dcdcdbe812ce13e9739cb54fa4), [publish](https://testnet.bscscan.com/tx/0x2130ca04abadb948bdb5c96f791725236cdeda644bf213f56b799e095e5164b1), [settle](https://testnet.bscscan.com/tx/0x4c704896f68d7f789e32975eaeeb2aa1a655091db1ff680363a920fe27d70f02) |
| Liquidation | $470 |  | short | [liquidate](https://testnet.bscscan.com/tx/0xfadadf4dcc5e9263688d712632b58c4e7d7e9fed16cbd0ab5b8be7066b28b34a), [settle](https://testnet.bscscan.com/tx/0x0ad33b304194b196e81090236e112d1d4e33a76f16da5f2bd3d9eb4c87f333c2) |

The lender received exactly 0.022563 cWBNB (10.10 × 1.05 / 470) and the borrower got the remaining 0.009437 back; the script checks both balances by decrypting them.

**Agreements #3, #4 and #5, two lenders and a cap on total borrowing.** Lender A and lender B are different wallets (B is the wallet that plays the auditor in the other runs). Each loan is $5 against 0.02 cWBNB at $600, so each is covered at 240% throughout; the price never moves. The second column is what only the borrower can decrypt.

| Step | Borrower's total | What lender A learns | Transactions |
|---|---|---|---|
| Lender A lends $5 with a cap of $8 on total borrowing | $5 | Routine check: covered, nothing published | [open](https://testnet.bscscan.com/tx/0xf0724c726bd5cffa9083d20ddc632856e04454b08fb9982b6407a366586d00bc), [draw](https://testnet.bscscan.com/tx/0xa1239cc579d840d7896f9b1cd3fb6c81fcdeb3db02bf972b67f3124ea784b2fc), [private check](https://testnet.bscscan.com/tx/0x071aa740c46cd2d30e01784073de7044cc42ac82a290950a489e08b2a50cc9b5) |
| Lender B lends $5, no cap | $10 | Nothing | [open](https://testnet.bscscan.com/tx/0x2696509af2b34763bdfced61ff516082614c565011c033798e6ef87436346143), [draw](https://testnet.bscscan.com/tx/0x2f6a4c7095580b8c6de9d72ab73d059b9f89d3b5c4649d4dc3197ce1df965f01) |
| A checks again | $10 | One bit: short. Margin call, although A's collateral is at 240% | [check](https://testnet.bscscan.com/tx/0xd0290e210b4f392d8202e3906667b7c6617dffbfb0b6ab69eec606df8001aa16), [publish](https://testnet.bscscan.com/tx/0x7aa36fda9c6bd515f117ce59fc26e589aa12190e2d93054f3586251585f52f8f), [settle](https://testnet.bscscan.com/tx/0xa6feefd2cf76d27d6060ce2520e6b3f90375ffb806cc6104c171b332bf97b7d6) |
| A second loan from A under the same cap | $10 | The draw paid zero | [open](https://testnet.bscscan.com/tx/0xb96b38a296e05ff26ac3989c8f09071225478f1bbfd11fdf05bde9cab6e04848), [draw](https://testnet.bscscan.com/tx/0x2ff28b1821ed6178395c95b5ecff6cf532ba65fcf074463d4d55cea10401e5b6) |
| Borrower repays $3 to B, then checks A's loan | $7 | One bit: covered. Back to Active | [repay](https://testnet.bscscan.com/tx/0x279bd5ecfb752c6339c2da6977178af19c97d0e8f5d66cadb127e1a9815dd02d), [check](https://testnet.bscscan.com/tx/0x417cb0e93caec8c35639e47c02e921c06ea4924e1def7bd551c6f8983ff38c91), [publish](https://testnet.bscscan.com/tx/0xf73f99115ed4aa24b58540218b2a6df5aeda4a970853fee1e7ac9628100227a4), [settle](https://testnet.bscscan.com/tx/0x7f96853e8ce35d11910c22aa893bed83772b1cb1451286214a3f86fb512d7448) |

The script decrypts the total as the borrower at each step, confirms that neither lender's wallet can decrypt it, then repays and closes all three agreements and checks that the total is back to zero.

## Cost

Gas on BSC testnet, from the logs above:

| Call | Gas |
|---|---|
| open | 1.39 M |
| accept | 0.29 M |
| postCollateral | 0.76 M |
| draw | 0.79 M |
| repay | 0.75 M |
| requestCheck | 0.38 M |
| publish | 0.11 M |
| settle a call | 0.38 M |
| request a close | 0.20 M |
| settle a close | 0.88 M |
| liquidate | 0.65 M |
| settle a liquidation | 1.24 M |

FHE cost per resulting value, measured with fhevm-forge `getHCU` in `test_hcu_perValueCosts`: debt after draw 3.38 M HCU, collateral after a withdrawal 2.83 M, a call or liquidation bit 2.62 M. The whole test suite runs with the HCU limits switched on.

Zama's relayer decrypted a published bit in 2.3 to 8.6 seconds; reading a sealed bit privately took 4.5 to 8.7 seconds.

## Run it

```bash
npm ci
forge soldeer install
forge test
```

84 tests. They run with `isolate = true`, so every call is its own transaction, as on chain. CI runs them on every push, together with the web type check, lint and build ([`.github/workflows/ci.yml`](./.github/workflows/ci.yml)).

End to end on BSC testnet. Copy `.env.example` to `.env` and fill in three funded testnet keys; the lender needs about 0.01 tBNB for gas, the borrower about 0.05 tBNB for gas and collateral.

```bash
cd ops && npm ci
set -a && . ../.env && set +a
node e2e.mjs
node e2e-liquidation.mjs
node e2e-covenant.mjs
node e2e-keeper.mjs
node keeper.mjs            # watch all of the lender's agreements; --once, --id N, --every SECONDS
```

Web app:

```bash
cd web && npm ci && npm run dev
```

The app is Next.js with wagmi and viem; encryption, private reads and public reveals run in the browser through Zama's `@zama-fhe/sdk` (3.9, its `bscTestnet` preset). The ops scripts in `ops/` still use `@zama-fhe/relayer-sdk/node`. An agreement page is readable without a wallet; connect the lender's, borrower's or auditor's wallet to unseal the book and act.

## Path to mainnet

The same bytecode runs on BSC mainnet: `ZamaMultiChainConfig` selects Zama's BSC mainnet coprocessor for chain 56. What changes:

- Price: Chainlink BNB/USD on BSC mainnet, [`0x0567F2323251f0Aab15c8dFb1967E4e8A7D42aeE`](https://bscscan.com/address/0x0567F2323251f0Aab15c8dFb1967E4e8A7D42aeE). The demo feeds exist only on testnet. Each agreement sets the oldest price it accepts, at most one day, and the contract refuses non-positive answers.
- Tokens: any ERC-7984 pair, for example an OpenZeppelin wrapper over WBNB for collateral and a confidential stablecoin for debt. Decimals may differ by up to five places; the contract scales them.
- Keeper: [`ops/keeper.mjs`](./ops/keeper.mjs) runs with the lender's key. It runs a sealed check on each of the lender's agreements every ten minutes, publishes a bit only when the status has to move, starts a liquidation once the cure window has closed, and settles any published answer left waiting. On 2026-12-20 it took agreement #10 from a routine check to a margin call, through the closed window, to liquidation with no one pressing a button ([log](./deployments/e2e-keeper-bsc-testnet-2026-12-20-v4.log)). For mainnet it still needs to run on every price update rather than on a timer, and to run as a service with alerts.

Done since the first version: a sealed flat fee, a term with a due date, terms bound to a hash at acceptance, per-agreement price age, token decimals. A separate review pass of the contract (an AI code review run without the author's context, not an audit by a firm) found two medium issues (a parked check could delay a liquidation; an auditor could be swapped before acceptance); both are fixed and tested. Slither runs in CI and fails the build on anything of high severity; it reports none in `CalpixEscrow`. What it does report is timestamp comparisons, events after external calls, and ignored return values of `FHE.allow`; the full output is in [`docs/slither.txt`](./docs/slither.txt).

Test coverage is not measured: `forge coverage` cannot compile Zama's fhevm-forge host contracts (stack too deep with coverage instrumentation, with or without `--ir-minimum`).

Not done yet: an external audit, interest that accrues over time, an allowlist of tokens and feeds, and a second oracle for when the feed stalls during a cure window.

## Known limits

- The status change itself is public, and so is the time of every transaction. Several status moves on an unchanged book narrow the call price.
- The published status is itself a signal. "This address is in a margin call" tells the market the borrower is under stress, even with every number hidden. So does the fact that the two addresses have a loan at all. The mitigation is a fresh address per loan for each side, which the app does not do for the user.
- After a liquidation the lender holds the seized collateral as a confidential balance. Unwrapping or selling it shows the amount, like any exit from a confidential token.
- Wrapping into and out of a confidential token shows the amount.
- A check computed before a real top-up can still open a margin call; a fresh check clears it, and no funds move on the old answer.
- The lender chooses the tokens and the feed. The borrower accepts a hash of them, but has to look at what they are.
- A removed auditor keeps access to what was already shared; the Zama ACL has no revocation.
- The opening check pays zero instead of reverting, so a failed draw is not visible on chain, but the borrower sees a zero balance change.
- The cap on total borrowing sees only loans in this contract, in the same token, from the same borrower address. A second address or a loan elsewhere is invisible to it.
- A demo feed is controlled by whoever created it and exists only so that a margin call can be shown in minutes. The agreement page names its owner.

## Name

From the Nahuatl *calpixqui*, the steward who collected tribute and kept the record of who owed what. No relation to Aztec Network.

## License

BSD-3-Clause-Clear. See [LICENSE](./LICENSE).

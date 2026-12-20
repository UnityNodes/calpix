# Calpix

[![ci](https://github.com/UnityNodes/calpix/actions/workflows/ci.yml/badge.svg)](https://github.com/UnityNodes/calpix/actions/workflows/ci.yml)

Tri-party collateral without the tri-party agent: the contract holds the collateral and runs the margin rules, and nobody outside the loan, the contract's operator included, can read the book. Built on the Zama Protocol (FHE) on BNB Chain.

A lender and a borrower open one agreement. Principal, collateral, debt and the three ratio lines are encrypted end to end. The contract enforces the opening ratio, opens a margin call with a cure window, and liquidates only what covers the debt plus the penalty, all on ciphertexts. The chain learns the status, never an amount, and the status moves only when it has to.

A lender can also cap what the borrower owes to all Calpix lenders together. It learns whether the cap holds, and nothing about the other loans. No custodian can run that check, because none sees every lender's loan.

- App: https://calpix.unitynodes.com/app
- Site: https://calpix.unitynodes.com
- Contract on BSC testnet: [`0x78Cc260a0376A983c69BA6Eb30208c226ad7f699`](https://testnet.bscscan.com/address/0x78Cc260a0376A983c69BA6Eb30208c226ad7f699)
- Privacy model and threats: [PRIVACY.md](./PRIVACY.md)

## Judge's path, two minutes, no wallet

1. Open [agreement #2](https://calpix.unitynodes.com/app/a/2). The page shows what anyone can see: the parties, the tokens, the status Liquidated. Every amount is a locked ciphertext.
2. Scroll to "What the chain saw". It lists every event of that loan, 26 of them including the two that added the demo auditor, with what each one revealed, and links each to BscScan. Open any of them and look for an amount; there is none.
3. On the same page press "No wallet? Decrypt as the public demo auditor". The borrower granted read access on #2 and #3 to a testnet account whose key is published in [`deployments/bsc-testnet.json`](./deployments/bsc-testnet.json); the browser signs with it and Zama's KMS decrypts the real ciphertexts: $10 principal, $0.10 fee, lines at 174 / 153 / 143%. Debt and collateral read zero because the loan has ended; "Show the values during the loan" then shows them as recorded mid-loan, including the 0.022563 cWBNB seized. The demo auditor can read and nothing else.
4. Open the [landing](https://calpix.unitynodes.com) section "One loan, six steps" and switch between "As a block explorer" and "As lender or borrower" to see each step both ways.
5. Open [agreement #3](https://calpix.unitynodes.com/app/a/3) and the landing section "Two lenders, one answer". Lender A capped the borrower's total borrowing at $8; when the borrower took $5 more from lender B, A's loan went into a margin call with its collateral at 240%, and returned to Active after the borrower repaid $3 to B. The timeline of #3 shows the two bits and no amounts.
6. To act yourself, connect a wallet on BSC testnet at [/app](https://calpix.unitynodes.com/app). "New agreement" with the demo feed creates a price feed that you own, so you can move the price and trigger a margin call in a minute.

## Judging criteria and where the evidence is

| Criterion | Evidence |
|---|---|
| Use case | [Who it is for](#who-it-is-for), [Why this needs FHE](#why-this-needs-fhe), [A cap on total borrowing](#a-cap-on-total-borrowing): a check across lenders that no custodian can run |
| Confidentiality design | [PRIVACY.md](./PRIVACY.md): 14 threats, each with a test; `test_probe_publishedBitsBracketTheCallPrice` against `test_probe_sealedBitsLeaveTheCallPriceUnknown`; CI scans 71 live escrow transactions for 18 known amounts and finds none ([`scripts/scan-plaintext.mjs`](./scripts/scan-plaintext.mjs)) |
| Functionality | 88 tests in CI; five agreements run end to end on BSC testnet through Zama's relayer and KMS, logs in [`deployments/`](./deployments) |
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

Checks are also rationed: each party gets six per agreement per hour, so neither side can run a fast series of private checks to narrow the other's numbers, such as the borrower's loans elsewhere under a cap. The borrower's budget is separate from the lender's, so the borrower can always check to cure.

What still leaks is the moment the status moves: when a margin call opens, the world learns the loan was under its call line at that price. That is the one bit the contract needs to enforce anything. Several moves on an unchanged book narrow the call price; the sizes stay hidden. The details are in [PRIVACY.md](./PRIVACY.md).

## Live on BSC testnet

| Contract | Address |
|---|---|
| CalpixEscrow | [`0x78Cc260a0376A983c69BA6Eb30208c226ad7f699`](https://testnet.bscscan.com/address/0x78Cc260a0376A983c69BA6Eb30208c226ad7f699) |
| ConfidentialWBNB (cWBNB, ERC-7984 wrapper over WBNB) | [`0x3E20Aa224A3d17317B5D81f669CA7387D2fb4730`](https://testnet.bscscan.com/address/0x3E20Aa224A3d17317B5D81f669CA7387D2fb4730) |
| Zama cUSDCMock, the debt token | [`0xbD875FBC6048461f703691793049Da082CeF9e78`](https://testnet.bscscan.com/address/0xbD875FBC6048461f703691793049Da082CeF9e78) |
| Chainlink BNB/USD | [`0x2514895c72f50D8bd4B4F9b1110F0D6bD2c97526`](https://testnet.bscscan.com/address/0x2514895c72f50D8bd4B4F9b1110F0D6bD2c97526) |
| DemoFeeds, gives each user a price feed they own, for the demo | [`0x1a162E281d63c00e1dD6E96EF7B0Bd860680c55B`](https://testnet.bscscan.com/address/0x1a162E281d63c00e1dD6E96EF7B0Bd860680c55B) |

The source of both contracts is verified on Sourcify: [CalpixEscrow](https://repo.sourcify.dev/97/0x78Cc260a0376A983c69BA6Eb30208c226ad7f699), [DemoFeeds](https://repo.sourcify.dev/97/0x1a162E281d63c00e1dD6E96EF7B0Bd860680c55B).

The agreements below ran through the real Zama relayer and KMS on 2026-12-20. Full logs: [`deployments/e2e-bsc-testnet-2026-12-20-v5.log`](./deployments/e2e-bsc-testnet-2026-12-20-v5.log), [`deployments/e2e-liquidation-bsc-testnet-2026-12-20-v5.log`](./deployments/e2e-liquidation-bsc-testnet-2026-12-20-v5.log), [`deployments/e2e-covenant-bsc-testnet-2026-12-20-v5.log`](./deployments/e2e-covenant-bsc-testnet-2026-12-20-v5.log). Earlier versions of the contract and their runs are listed in [`deployments/bsc-testnet.json`](./deployments/bsc-testnet.json).

**Agreement #1, repaid and closed.** $5 and a $0.05 fee against 0.03 cWBNB on Chainlink. A routine check stays sealed and the status stays Active; the borrower repays $5.05; close returns the collateral.
[open](https://testnet.bscscan.com/tx/0x94cb44b2f972ad57c618d88ace9bd521cb894b67b514ba412744c57c64061011) ·
[accept](https://testnet.bscscan.com/tx/0xab2e87a561b1e2bcd0a81835d760605577265755255ca5a9c1e17b65ba20b263) ·
[collateral](https://testnet.bscscan.com/tx/0xae39116488c78e6b7984bf66b22fc6d3996c17930e13491acb2c95fb82e16129) ·
[draw](https://testnet.bscscan.com/tx/0x410e0066f757ed12c09ea7e986ce90d8b5585ed0400197bd0c7b840fbeab0eb9) ·
[private check](https://testnet.bscscan.com/tx/0xb5954954c3b25ef497eddf7d92411cdb070f8935f7510d18761855224224ff2f) ·
[repay](https://testnet.bscscan.com/tx/0x227f73a9d4201d0a895d18c75d78a16db889654c8032476c7204f255301542d9) ·
[close](https://testnet.bscscan.com/tx/0x4082128c8bac7f6000a163fb82e09af8b832546661c498e3c6f86ada5bbc6ae2) ·
[settle](https://testnet.bscscan.com/tx/0x3f30037fb05b4055f9728a96043729655f65dc3ff5175bd9c3191c28b1272d31)

**Agreement #2, a dodge that fails, margin call, cure, liquidation.** $10 and a $0.10 fee against 0.03 cWBNB at $600 with a 120-second cure window, on a demo feed. Ratios are collateral value over the debt of $10.10.

| Step | Price | Ratio (parties only) | Public bit | Transactions |
|---|---|---|---|---|
| Draw, routine check | $600 | 178.2% | none | [draw](https://testnet.bscscan.com/tx/0xd0258cd58fc6373f8159269c0772e34137c526b1e0fce2ae1d788d983bd4c3bd), [private check](https://testnet.bscscan.com/tx/0x500cd861da64efe46fd364ac54b5c786a867d8cd2827d4c49e7ad5ac48665c88) |
| Borrower posts zero twice to erase the check; margin call lands anyway | $500 | 148.5% | short | [check](https://testnet.bscscan.com/tx/0x5ff8f105b0a0fdeea63d05e8395dcd56b74cec479477ace255efdf62df05d36c), [zero top-up](https://testnet.bscscan.com/tx/0xf3a03f193acebe800964064a10683854276d6cfd1e5574ed2112c41a7a4f26dd), [publish](https://testnet.bscscan.com/tx/0x4e9e8e5e3b45163fde0b6451b768ec2b62aa42d991c5d9bf071d8ea8ffd62b72), [zero top-up](https://testnet.bscscan.com/tx/0xe99a1a6b8bff5035ded2e603ec64e75c6ea9403c4a2c0627f1e4f6b933d724e6), [settle](https://testnet.bscscan.com/tx/0x348e7240867e17135aad4017a5188daf7ebc1eb32b1af76a02d2236785d12c6f) |
| Top-up, cure | $500 | 158.4% | covered | [top-up](https://testnet.bscscan.com/tx/0xf815f5860aad8656387fe1830c4141834b7e9509e226022ebfe2157bd41efcf3), [check](https://testnet.bscscan.com/tx/0x70156deb76d694975ef960a05eee97fd4c2431da773091209e4bfc283b8217f1), [publish](https://testnet.bscscan.com/tx/0x00c5af6185186d648f43ca0cc02039d7f1f90c16025ee59a7d0e117e142b1cb6), [settle](https://testnet.bscscan.com/tx/0xa849649509874c193f982ecb50d374da8b158bb6f3dc34b0a6fde2580164f7dd) |
| Second call | $470 | 148.9% | short | [check](https://testnet.bscscan.com/tx/0xcbf6ba1c24c908fc69956859cfe69de193fa9e410a37bb391a281a27692ea119), [publish](https://testnet.bscscan.com/tx/0x5ef439c48f870e5aa72c43f95f6589b51de604db2a0c4039864acf9c499ffcaf), [settle](https://testnet.bscscan.com/tx/0x26031de8b8217543cc24446a5d5694154da43300258ce5cb65a476a48fd9088d) |
| Window closed | $470 | 148.9% | short | [check](https://testnet.bscscan.com/tx/0x4bd01e274a3bed2ac9c406a85305bda5d61f530298b955829a5af3ecb1aa43ff), [publish](https://testnet.bscscan.com/tx/0x8c617e9b099dd50d9551780121c3b70a300ff8332e3f057eb5a7ee1a45d6f396), [settle](https://testnet.bscscan.com/tx/0xc05e0b5bfa06db7652286edbc5ca4c04a4ee960b85f21cf35eb9751fa094f144) |
| Liquidation | $470 |  | short | [liquidate](https://testnet.bscscan.com/tx/0x20cc53b1a685a4930f28ba58d718ed3da851c053ad0af1e21555a9a3432caa78), [settle](https://testnet.bscscan.com/tx/0xe8c139dc13535f5ad754b9dc141e109f66f8237741c839e450cbf1a5dc0397fe) |

The lender received exactly 0.022563 cWBNB (10.10 × 1.05 / 470) and the borrower got the remaining 0.009437 back; the script checks both balances by decrypting them.

**Agreements #3, #4 and #5, two lenders and a cap on total borrowing.** Lender A and lender B are different wallets (B is the wallet that plays the auditor in the other runs). Each loan is $5 against 0.02 cWBNB at $600, so each is covered at 240% throughout; the price never moves. The second column is what only the borrower can decrypt.

| Step | Borrower's total | What lender A learns | Transactions |
|---|---|---|---|
| Lender A lends $5 with a cap of $8 on total borrowing | $5 | Routine check: covered, nothing published | [open](https://testnet.bscscan.com/tx/0x1864b065c229698bf47e3809d1edbd2cdeab90e5b1150bf3d6bccac98468e5ee), [draw](https://testnet.bscscan.com/tx/0x3406dd8721f5c57cf572745eb7c7923f66b764bffad4fcde3aebceac7ee5a34f), [private check](https://testnet.bscscan.com/tx/0xf73f133bacce2a2777618665534152ad627c146b6dfb19f1b24b12ae5edd835e) |
| Lender B lends $5, no cap | $10 | Nothing | [open](https://testnet.bscscan.com/tx/0xdc1e02566e5470fcc40f904f6300161e046895931debf23a14753ca0cab7409e), [draw](https://testnet.bscscan.com/tx/0xc980c57781a82744865f8a85a3f72a6071cd7bdd48057615c554b776d5a4236d) |
| A checks again | $10 | One bit: short. Margin call, although A's collateral is at 240% | [check](https://testnet.bscscan.com/tx/0xfc73e0691251aacad7c787c975d67db0ca1df5f5b274dfe4a6e820620bbe1d9b), [publish](https://testnet.bscscan.com/tx/0x505334b3a4074a3809f986613c9ca5d0f131f641f996e3903f77f7e2a0d8c72c), [settle](https://testnet.bscscan.com/tx/0x4de06fea1deb2c98828b03b6451454dec02afc5e3272d2cb99465f8770253ff9) |
| A second loan from A under the same cap | $10 | The draw paid zero | [open](https://testnet.bscscan.com/tx/0xcb4674a30a1faf284869c2dda25bb43ac41b465030ca1f04caeef9824264cb80), [draw](https://testnet.bscscan.com/tx/0x8b4a0a8dadc1d5a7236b06877e04ddb18090ec35e6d676003a5328f93bb70d26) |
| Borrower repays $3 to B, then checks A's loan | $7 | One bit: covered. Back to Active | [repay](https://testnet.bscscan.com/tx/0x10d1da10fba9874ed8bc12c4af5cfea313fadc6cf93c6ed1106c3eb260946570), [check](https://testnet.bscscan.com/tx/0x41079052f85d0ee938f08cb153ff517068bf6056c5c54372b42847e255f0bfb1), [publish](https://testnet.bscscan.com/tx/0xd016c8c7008f0ef5fdff2f8c02530b4f4dfa6ab6fc2f64d54f052a680cc5bfe6), [settle](https://testnet.bscscan.com/tx/0x372eff007c67aee7982d7b795c0c357ae5b1b6cbbe1ea672fda5ffa72ade01bb) |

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

88 tests. They run with `isolate = true`, so every call is its own transaction, as on chain. CI runs them on every push, together with the web type check, lint and build ([`.github/workflows/ci.yml`](./.github/workflows/ci.yml)).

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

## What we learned about FHEVM

Things that were not obvious from the docs, each with the test or transaction that shows it.

- **Scalar operands are public.** `FHE.op(encrypted, plain)` sends the plain value to Zama's executor ([`0x24f6…Ece08`](https://testnet.bscscan.com/address/0x24f6bBCd97E2FE90E43cb9C32B89A9828d8Ece08)), and its event carries that value in clear. Our plaintext scanner found `1000000` in every `open`: it is `MAX_RATIO_BPS`, the cap on the encrypted thresholds. Every scalar in `CalpixEscrow` is a constant, a price or a public term, so nothing secret goes this way; the scanner in CI would flag a known amount if one did.
- **A decrypted bit is an oracle.** One bit per check, lined up against a public price, finds the call price in 31 checks (`test_probe_publishedBitsBracketTheCallPrice`). Hence sealed checks, publishing only when the status must move, and six checks per party per hour (`test_budget_*`).
- **Fail without reverting.** A revert on "not enough collateral" would publish the comparison. A failed draw pays zero through `FHE.select` instead (`test_draw_paysNothingWhenCollateralIsShort`), and a sealed check leaves the same events whether the loan is covered or short (`test_sealedCheck_publicTranscriptIsTheSameWhetherCoveredOrShort`).
- **ACL grants cannot be taken back.** A removed auditor keeps the handles it was given. Calpix gives every new value a fresh handle shared only with the current parties (`test_removeAuditor_stopsAccessToNewState`, `test_auditor_losesAccessToNewStateAfterMandateEnds`).
- **Public decryption is a two-step protocol.** The contract asks, the KMS signs off chain, anyone brings the proof back. `settle` checks the signature, rejects replays and expires old requests (`test_settle_rejectsForgedResult`, `test_settle_rejectsReplay`, `test_settle_rejectsExpiredRequest`).
- **Encrypted arithmetic wraps silently.** Ratio maths runs in `euint128` and the borrower's total across lenders is kept in 128 bits, so sums cannot overflow at the sizes the contract allows ([PRIVACY.md](./PRIVACY.md), threats 7 and 14).
- **HCU is the real budget.** Measured per resulting value in `test_hcu_perValueCosts`: debt after a draw 3.38 M, a call check 2.62 M with the cap included, collateral after a withdrawal 2.83 M.

## Path to mainnet

The same bytecode runs on BSC mainnet: `ZamaMultiChainConfig` selects Zama's BSC mainnet coprocessor for chain 56. What changes:

- Price: Chainlink BNB/USD on BSC mainnet, [`0x0567F2323251f0Aab15c8dFb1967E4e8A7D42aeE`](https://bscscan.com/address/0x0567F2323251f0Aab15c8dFb1967E4e8A7D42aeE). The demo feeds exist only on testnet. Each agreement sets the oldest price it accepts, at most one day, and the contract refuses non-positive answers.
- Tokens: any ERC-7984 pair, for example an OpenZeppelin wrapper over WBNB for collateral and a confidential stablecoin for debt. Decimals may differ by up to five places; the contract scales them. There is no confidential stablecoin on BSC mainnet yet: Zama has deployed its ACL, coprocessor and KMS verifier there, but has not published a wrappers registry for chain 56 and says confidential tokens launch on BNB Chain in 2027. On testnet the debt token is Zama's own `cUSDCMock` from its registry; the collateral wrapper `ConfidentialWBNB` is ours, because the registry has none for WBNB. On mainnet Calpix takes both from Zama's registry rather than deploying its own.
- Keeper: [`ops/keeper.mjs`](./ops/keeper.mjs) runs with the lender's key. It runs a sealed check on each of the lender's agreements every ten minutes, publishes a bit only when the status has to move, starts a liquidation once the cure window has closed, and settles any published answer left waiting. On 2026-12-20 it took agreement #6 from a routine check to a margin call, through the closed window, to liquidation with no one pressing a button ([log](./deployments/e2e-keeper-bsc-testnet-2026-12-20-v5.log)). It runs as a systemd service on our server with a heartbeat and webhook alerts ([`ops/systemd/`](./ops/systemd)); on mainnet it should also run on every price update rather than only on a timer.

Before deploying, [`ops/preflight.mjs`](./ops/preflight.mjs) checks the chain against [`deployments/bsc-mainnet.config.json`](./deployments/bsc-mainnet.config.json): Zama's contracts, the feed and its freshness, the wrappers in Zama's registry, decimals, and that a deployed escrow has this repo's bytecode. On 2026-12-20 mainnet passes everything except the two wrappers and the escrow, which do not exist yet; [`script/DeployMainnet.s.sol`](./script/DeployMainnet.s.sol) refuses any chain but 56 and runs only when told to. What to do when the feed stalls, the keeper stops, Zama's relayer is down or a key leaks is in [`docs/RUNBOOK.md`](./docs/RUNBOOK.md).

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

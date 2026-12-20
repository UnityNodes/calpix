# Calpix

[![ci](https://github.com/UnityNodes/calpix/actions/workflows/ci.yml/badge.svg)](https://github.com/UnityNodes/calpix/actions/workflows/ci.yml)

Tri-party collateral without the tri-party agent: the contract holds the collateral and runs the margin rules, and nobody outside the loan, the contract's operator included, can read the book. Built on the Zama Protocol (FHE) on BNB Chain.

A lender and a borrower open one agreement. Principal, collateral, debt and the three ratio lines are encrypted end to end. The contract enforces the opening ratio, opens a margin call with a cure window, and liquidates only what covers the debt plus the penalty, all on ciphertexts. The chain learns one bit, and only when the status has to move.

- App: https://calpix.unitynodes.com/app
- Site: https://calpix.unitynodes.com
- Contract on BSC testnet: [`0x7A1D15b90062042BBA65Cd64351216D27b7A8e26`](https://testnet.bscscan.com/address/0x7A1D15b90062042BBA65Cd64351216D27b7A8e26)
- Privacy model and threats: [PRIVACY.md](./PRIVACY.md)

## Judge's path, two minutes, no wallet

1. Open [agreement #2](https://calpix.unitynodes.com/app/a/2). The page shows what anyone can see: the parties, the tokens, the status Liquidated. Every amount is a locked ciphertext.
2. Scroll to "What the chain saw". It lists every event of that loan, 24 of them, with what each one revealed, and links each to BscScan. Open any of them and look for an amount; there is none.
3. On the same page press "No wallet? Show what the lender reads". It shows the numbers behind the ciphertexts, as recorded by the script that ran the loan: $10 principal, lines at 174 / 153 / 143%, 0.022563 cWBNB seized. A party's wallet decrypts the same values.
4. Open the [landing](https://calpix.unitynodes.com) section "One loan, six steps" and switch between "As a block explorer" and "As lender or borrower" to see each step both ways.
5. To act yourself, connect a wallet on BSC testnet at [/app](https://calpix.unitynodes.com/app). "New agreement" with the demo feed creates a price feed that you own, so you can move the price and trigger a margin call in a minute.

## Judging criteria and where the evidence is

| Criterion | Evidence |
|---|---|
| Use case | [Who it is for](#who-it-is-for), [Why this needs FHE](#why-this-needs-fhe) |
| Confidentiality design | [PRIVACY.md](./PRIVACY.md): 13 threats, each with a test; `test_probe_publishedBitsBracketTheCallPrice` against `test_probe_sealedBitsLeaveTheCallPriceUnknown` |
| Functionality | 67 tests in CI; two agreements run end to end on BSC testnet through Zama's relayer and KMS, logs in [`deployments/`](./deployments) |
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

## Why checks are sealed

If every check published its bit, anyone could line up the bits against the public price and find the liquidation price. The test `test_probe_publishedBitsBracketTheCallPrice` does exactly that: 31 published checks between $700 and $400 pin the call price to within $10. With sealed checks, `test_probe_sealedBitsLeaveTheCallPriceUnknown` runs the same 31 checks and learns nothing, and `test_sealedCheck_publicTranscriptIsTheSameWhetherCoveredOrShort` shows that the events of a sealed check look the same whether the loan is covered or short.

What still leaks is the moment the status moves: when a margin call opens, the world learns the loan was under its call line at that price. That is the one bit the contract needs to enforce anything. Several moves on an unchanged book narrow the call price; the sizes stay hidden. The details are in [PRIVACY.md](./PRIVACY.md).

## Live on BSC testnet

| Contract | Address |
|---|---|
| CalpixEscrow | [`0x7A1D15b90062042BBA65Cd64351216D27b7A8e26`](https://testnet.bscscan.com/address/0x7A1D15b90062042BBA65Cd64351216D27b7A8e26) |
| ConfidentialWBNB (cWBNB, ERC-7984 wrapper over WBNB) | [`0x3E20Aa224A3d17317B5D81f669CA7387D2fb4730`](https://testnet.bscscan.com/address/0x3E20Aa224A3d17317B5D81f669CA7387D2fb4730) |
| Zama cUSDCMock, the debt token | [`0xbD875FBC6048461f703691793049Da082CeF9e78`](https://testnet.bscscan.com/address/0xbD875FBC6048461f703691793049Da082CeF9e78) |
| Chainlink BNB/USD | [`0x2514895c72f50D8bd4B4F9b1110F0D6bD2c97526`](https://testnet.bscscan.com/address/0x2514895c72f50D8bd4B4F9b1110F0D6bD2c97526) |
| DemoFeeds, gives each user a price feed they own, for the demo | [`0x1a162E281d63c00e1dD6E96EF7B0Bd860680c55B`](https://testnet.bscscan.com/address/0x1a162E281d63c00e1dD6E96EF7B0Bd860680c55B) |

The source of both contracts is verified on Sourcify: [CalpixEscrow](https://repo.sourcify.dev/97/0x7A1D15b90062042BBA65Cd64351216D27b7A8e26), [DemoFeeds](https://repo.sourcify.dev/97/0x1a162E281d63c00e1dD6E96EF7B0Bd860680c55B).

Both agreements below ran through the real Zama relayer and KMS on 2026-12-19. Full logs: [`deployments/e2e-bsc-testnet-2026-12-19-v3.log`](./deployments/e2e-bsc-testnet-2026-12-19-v3.log), [`deployments/e2e-liquidation-bsc-testnet-2026-12-19-v3.log`](./deployments/e2e-liquidation-bsc-testnet-2026-12-19-v3.log). Earlier versions of the contract and their runs are listed in [`deployments/bsc-testnet.json`](./deployments/bsc-testnet.json).

**Agreement #1, repaid and closed.** $5 and a $0.05 fee against 0.03 cWBNB on Chainlink. A routine check stays sealed and the status stays Active; the borrower repays $5.05; close returns the collateral.
[open](https://testnet.bscscan.com/tx/0x55053397f93ed4545aa06cac608f3504db06be26cb8eac47da3900d361927db3) ·
[accept](https://testnet.bscscan.com/tx/0x954d12b44d1e5080464e3c1a8bf50761aa4e0f09eb83038bc8f8fc6661c01ebe) ·
[pledge](https://testnet.bscscan.com/tx/0x4f9cb112b57ed2e48ebdd64b61c74953cdb1934447982801e7b5b4d10adaa991) ·
[draw](https://testnet.bscscan.com/tx/0xe2c1e0f216d9429a100623e26fb2a35165bd504edddf14540d8d7c9bef459f75) ·
[sealed check](https://testnet.bscscan.com/tx/0x3ae9360bf458c9fa341a856ca347f4938bb78f9c9abef0be04c96fabdc6c58fe) ·
[repay](https://testnet.bscscan.com/tx/0xa914c4d81b568600783df2bcfa2629382eaa93d48abcbff9a8c42e66c4e3d67f) ·
[close](https://testnet.bscscan.com/tx/0x6ec0b6328fb3edaf92b64de0673a863e6bbea6bee1aa57be49281013db966fa2) ·
[settle](https://testnet.bscscan.com/tx/0x6a66ac7ac73ee50878c91333567124c47288070ea49ab3d33897c124b8832020)

**Agreement #2, a dodge that fails, margin call, cure, liquidation.** $10 and a $0.10 fee against 0.03 cWBNB at $600 with a 120-second cure window, on a demo feed. Ratios are collateral value over the debt of $10.10.

| Step | Price | Ratio (parties only) | Public bit | Transactions |
|---|---|---|---|---|
| Draw, routine check | $600 | 178.2% | none | [draw](https://testnet.bscscan.com/tx/0x0700825c688ca8de810d1281503d00a80f652e493b5b37566b1f1d756e6daeae), [sealed check](https://testnet.bscscan.com/tx/0x92bd82c53aaf9c98b0684bb924c5cdee8336f73b130320098fae5756ec93ff23) |
| Borrower posts zero twice to erase the check; margin call lands anyway | $500 | 148.5% | short | [check](https://testnet.bscscan.com/tx/0x390eec220c6bb710850e31303e79d85023b2b717b590449743885fb1f935bd53), [zero top-up](https://testnet.bscscan.com/tx/0xc3ace9f518bc99f0675d9df2f9194a543910bc7a839ddc06907d0ae114a113ed), [publish](https://testnet.bscscan.com/tx/0xc43742ac3d04937131acefcffebcd9e37483b034844ca50538758ebe3a321216), [zero top-up](https://testnet.bscscan.com/tx/0x301ce43a4e3b81f7c305de35e2164348b96c38a8fac56cb62380d300e9ed12d3), [settle](https://testnet.bscscan.com/tx/0xe43f37c595b18550aeca1f5b1a38678e022d534e377132c0b84c4cce6a0eff5e) |
| Top-up, cure | $500 | 158.4% | covered | [top-up](https://testnet.bscscan.com/tx/0xbc6bee58ad5625c42a818a8146dacfc4e463fd3729dd9a5ddca9fee5f319af69), [check](https://testnet.bscscan.com/tx/0xbf21dcf70f6e5a4c87d19ade7b8afca7e2c6ee23489c4a6419e3717a4bace231), [publish](https://testnet.bscscan.com/tx/0xccf111197f7f81ef266335e06b5bd7333517e423cdced3e7828100bc40480aba), [settle](https://testnet.bscscan.com/tx/0xfb98fde2053712c829143eea71608348d1d42ee64f3df71d9ed6fc4f4a53fecc) |
| Second call | $470 | 148.9% | short | [check](https://testnet.bscscan.com/tx/0x566490079e2561b04b0726c90874e8b8eb7f9b32ade6cbf1d343ade2d077f388), [publish](https://testnet.bscscan.com/tx/0x0a2797a72c3c62d7e9501288f053415536751f9c665cd95fa752e1302e314b78), [settle](https://testnet.bscscan.com/tx/0x0bb83f39ea3a3bb3d53b4ac7d799ddbc488eef7ed25532292d88dafe7c3d0d29) |
| Window closed | $470 | 148.9% | short | [check](https://testnet.bscscan.com/tx/0xe083f2b305aa0100b0dcbefe4cba1910f41d4959daefe4b6cad6480e7bb9a21d), [publish](https://testnet.bscscan.com/tx/0x50a8cc0ee6e8e1023f05a8b3e89c6c6e95597c20de5b4052b73c15a0607d5755), [settle](https://testnet.bscscan.com/tx/0xd412470c92545de9a37bea248a2784330c5decae1d599cad3c3b91cc52e40d98) |
| Liquidation | $470 | | short | [liquidate](https://testnet.bscscan.com/tx/0xf1cf7b119ad57d7810649fcf6f1a9167275b1d99cd588a53bfaf7bb4f05009b9), [settle](https://testnet.bscscan.com/tx/0x40a931ee15befa9d608ad49c67948a6b96f6ea6fd53f99d65e81849d868295e7) |

The lender received exactly 0.022563 cWBNB (10.10 × 1.05 / 470) and the borrower got the remaining 0.009437 back; the script checks both balances by decrypting them.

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

FHE cost per resulting value, measured with fhevm-forge `getHCU` in `test_hcu_perValueCosts`: debt after draw 3.35 M HCU, collateral after a withdrawal 2.83 M, a call or liquidation bit 2.59 M. The whole test suite runs with the HCU limits switched on.

Zama's relayer decrypted a published bit in 2.3 to 8.6 seconds; reading a sealed bit privately took 4.5 to 8.7 seconds.

## Run it

```bash
npm ci
forge soldeer install
forge test
```

67 tests. They run with `isolate = true`, so every call is its own transaction, as on chain. CI runs them on every push, together with the web type check, lint and build ([`.github/workflows/ci.yml`](./.github/workflows/ci.yml)).

End to end on BSC testnet. Copy `.env.example` to `.env` and fill in three funded testnet keys; the lender needs about 0.01 tBNB for gas, the borrower about 0.05 tBNB for gas and collateral.

```bash
cd ops && npm ci
set -a && . ../.env && set +a
node e2e.mjs
node e2e-liquidation.mjs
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
- Keeper: today a party starts each check. Production needs a watcher run by the lender, or by both sides, that checks on every price move and publishes only when the bit is actionable.

Done since the first version: a sealed flat fee, a term with a due date, terms bound to a hash at acceptance, per-agreement price age, token decimals. A separate review pass of the contract (an AI code review run without the author's context, not an audit by a firm) found two medium issues (a parked check could delay a liquidation; an auditor could be swapped before acceptance); both are fixed and tested. Slither runs in CI and fails the build on anything of high severity; it reports none in `CalpixEscrow`. What it does report is timestamp comparisons, events after external calls, and ignored return values of `FHE.allow`; the full output is in [`docs/slither.txt`](./docs/slither.txt).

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
- A demo feed is controlled by whoever created it and exists only so that a margin call can be shown in minutes. The agreement page names its owner.

## Name

From the Nahuatl *calpixqui*, the steward who collected tribute and kept the record of who owed what. No relation to Aztec Network.

## License

BSD-3-Clause-Clear. See [LICENSE](./LICENSE).

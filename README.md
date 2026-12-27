# Calpix

[![ci](https://github.com/UnityNodes/calpix/actions/workflows/ci.yml/badge.svg)](https://github.com/UnityNodes/calpix/actions/workflows/ci.yml)

Margin loans the market can't read: a bilateral loan escrow on BNB Chain where the amounts and the liquidation line stay encrypted with Zama FHE, and the contract still runs the margin call and the liquidation.

[Demo video, 2:53](https://calpix.unitynodes.com/demo) · [Live run, no wallet](https://calpix.unitynodes.com/app/live) · [Leak Lab](https://calpix.unitynodes.com/app/leak) · [App](https://calpix.unitynodes.com/app) · [Site](https://calpix.unitynodes.com) · [Contract on BSC testnet](https://testnet.bscscan.com/address/0x92207D19523E8241c7B1eAcA210FfA191b6022EA) · [Privacy model](./PRIVACY.md) · [Live runs](./docs/RUNS.md)

- **What is encrypted.** Principal, fee, collateral, debt and the opening, call and liquidation lines. Only the lender, the borrower and an auditor the borrower accepts can decrypt them.
- **What the chain learns.** The status of the loan, never an amount. A check of the lines stays sealed between the parties; one bit goes public only when the status has to move.
- **A cap across lenders.** A lender can cap what the borrower owes to all Calpix lenders together. The contract adds up the loans without anyone reading them and tells the lender one bit: over the cap or not.

## Judge's path, no wallet

1. Open the [live run](https://calpix.unitynodes.com/app/live) and press the buttons. Your browser generates two wallets, a lender and a borrower, encrypts every amount itself and signs every transaction on BSC testnet; our server only sends the two addresses test BNB for gas. You open a loan with encrypted terms, post collateral and draw, run a sealed check that publishes nothing, then drop the price so that one bit turns public and starts a margin call. Then you choose: top up and repay, or stay silent and watch the liquidation. Each step links its transactions and says what each side learned, and you can decrypt the numbers as the lender, as the borrower, or as the public demo auditor. About four minutes. The faucet serves three runs per address an hour and 30 a day in total. If the demo is out of test BNB, the recorded runs below show the same flow.
2. Open the [Leak Lab](https://calpix.unitynodes.com/app/leak) and press "Walk the price down". The same loan runs twice. Public, its call price is known from the first block. On Calpix an outsider has only a ceiling that follows the price, until the margin call shows the line at the moment it is crossed. No wallet, five seconds. The numbers are those of the Forge tests the page names.
3. Open [agreement #2](https://calpix.unitynodes.com/app/a/2). The page shows what anyone can see: the parties, the tokens, the status Liquidated. Every amount is a locked ciphertext.
4. Scroll to "What the chain saw". It lists every event of that loan, 26 of them including the two that added the demo auditor, with what each one revealed, and links each to BscScan. Open any of them and look for an amount; there is none.
5. On the same page press "No wallet? Decrypt as the public demo auditor". The borrower granted read access on #2 and #3 to a testnet account whose key is published in [`deployments/bsc-testnet.json`](./deployments/bsc-testnet.json); the browser signs with it and Zama's KMS decrypts the real ciphertexts: $10 principal, $0.10 fee, lines at 174 / 153 / 143%. Debt and collateral read zero because the loan has ended; "Show the values during the loan" then shows them as recorded mid-loan, including the 0.022563 cWBNB seized. The demo auditor can read and nothing else.
6. Open the [landing](https://calpix.unitynodes.com) section "One loan, six steps" and switch between "As a block explorer" and "As lender or borrower" to see each step both ways.
7. Open [agreement #3](https://calpix.unitynodes.com/app/a/3) and the landing section "Two lenders, one answer". Lender A capped the borrower's total borrowing at $8; when the borrower took $5 more from lender B, A's loan went into a margin call with its collateral at 240%, and returned to Active after the borrower repaid $3 to B. The timeline of #3 shows the two margin bits, the closing bit and no amounts.
8. To act yourself, connect a wallet on BSC testnet at [/app](https://calpix.unitynodes.com/app). "New agreement" with the demo feed creates a price feed that you own, so you can move the price and trigger a margin call in a minute.

## Judging criteria and where the evidence is

| Criterion | Evidence |
|---|---|
| Use case | [Who it is for](./docs/USE-CASE.md), [Why this needs FHE](#why-this-needs-fhe), [A cap on total borrowing](#a-cap-on-total-borrowing-across-lenders): a check across lenders that nobody has to be trusted with |
| Confidentiality design | [PRIVACY.md](./PRIVACY.md): 15 threats; each one the contract can stop names its test, and the two it cannot (metadata, wrapping) are stated as limits; `test_probe_aLenderWhoActsRevealsTheCallPriceOnlyAtTheCrossing` measures what an outsider can still infer; CI scans 71 live escrow transactions for 18 known amounts and finds none ([`scripts/scan-plaintext.mjs`](./scripts/scan-plaintext.mjs)); the [Leak Lab](https://calpix.unitynodes.com/app/leak) replays that probe in the browser |
| Functionality | 142 tests in CI; seven agreements run end to end by script on BSC testnet through Zama's relayer and KMS, every transaction in [docs/RUNS.md](./docs/RUNS.md); a [live run](https://calpix.unitynodes.com/app/live) in which any visitor's browser holds both keys and signs a loan through to a repayment or a liquidation |
| UX | [Live run](https://calpix.unitynodes.com/app/live): the whole loan in seven buttons with no wallet extension, encrypted and signed in the visitor's own browser; [the app](https://calpix.unitynodes.com/app) for your own wallet; agreement pages readable without a wallet, with a public timeline |
| Mainnet readiness | [Path to mainnet](#path-to-mainnet), [Cost](./docs/COSTS.md), [Known limits](#known-limits), [`docs/slither.txt`](./docs/slither.txt), [SECURITY.md](./SECURITY.md) |

## Why this needs FHE

A public call line and liquidation line tell every trader the price at which a known desk becomes a forced seller, and how much it will sell. We think this is a main reason such loans stay off public chains; [the use case page](./docs/USE-CASE.md) has the sources and says what we have not confirmed with a desk.

- **A custodian or a TEE** hides the numbers by holding them: one operator sees the book and can move the collateral.
- **Zero-knowledge proofs** could prove each check, but someone has to be online to prove it, and the balances and the seized amounts still have to live and move somewhere as hidden amounts.
- **FHE** lets the contract hold the book as ciphertexts and compute on it itself: the opening test, every check, the seizure. Trust moves to Zama's KMS threshold committee, which never holds the collateral.

Who would use it, and the evidence that the problem is real, is in [docs/USE-CASE.md](./docs/USE-CASE.md).

## How one agreement runs

```mermaid
sequenceDiagram
    participant L as Lender
    participant B as Borrower
    participant E as CalpixEscrow
    participant Z as Zama KMS
    L->>E: open, terms encrypted in the browser
    B->>E: accept the terms hash, post encrypted collateral
    B->>E: draw
    E-->>B: principal, or zero if the opening ratio fails
    L->>E: requestCheck
    E-->>L: sealed bit, only the parties can read it
    L->>E: publish, only if the status has to move
    Z-->>E: signed bit, status becomes MarginCall
    B->>E: top up, check, publish
    Z-->>E: signed bit, status returns to Active
```

| Step | Who | What happens on chain |
|---|---|---|
| Open | lender | Terms are encrypted in the browser: principal, a flat fee, opening ratio, call line, liquidation line. Public terms: tokens, price feed, cure window, term, oldest price accepted, penalty. The contract clamps the lines so that call ≤ open and liquidation ≤ call, and the fee so that it is at most the principal. |
| Accept, pledge | borrower | Accepts a hash of exactly those terms, so nothing can be swapped after the borrower read them, and posts collateral as a confidential ERC-7984 transfer. |
| Draw | borrower | The contract compares collateral × price with (principal + fee) × opening ratio on ciphertexts and pays the principal, or zero if short. Outsiders cannot tell which. The fee is added to the debt only if something was paid. |
| Check | lender or borrower | The contract computes "below the line?" as an encrypted bit that only the parties and the auditor can read. If nothing needs to change, it stays sealed and expires in 15 minutes. |
| Publish, settle | lender or borrower | When the bit must move the status, a party publishes it. Zama's KMS decrypts it, the signed result is checked on chain, and the status changes: margin call with a cure window, cure, or liquidatable. Below the liquidation line there is no window. |
| Liquidate | lender | The contract rechecks "still short?" at that moment, then seizes min(collateral, debt × (1 + penalty) / price) and returns the rest to the borrower, both as encrypted transfers. |
| Repay, close | borrower | Repays any amount; once the encrypted debt is zero, the collateral comes back. After the due date an unpaid loan counts as short whatever the price. |

## What is encrypted and who can decrypt it

| Value | Type | Lender | Borrower | Auditor | Everyone else |
|---|---|---|---|---|---|
| Principal | `euint64` | yes | yes | yes | no |
| Fee | `euint64` | yes | yes | yes | no |
| Collateral held | `euint64` | yes | yes | yes | no |
| Debt outstanding | `euint64` | yes | yes | yes | no |
| Opening, call and liquidation ratios | `euint64` | yes | yes | yes | no |
| Seized and refunded amounts | `euint64` | seized, in its token balance | refund, in its token balance | no handle; only what it read before | no |
| Result of a routine check | `ebool` | yes | yes | yes | no |
| A result a party publishes to move the status | `ebool`, then public | yes | yes | yes | yes |

Public on purpose: the two addresses, the tokens, the price feed, the cure window, the term and the status. The full model, 15 threats, a roles table and a red-team table are in [PRIVACY.md](./PRIVACY.md).

## A cap on total borrowing across lenders

Each lender in a bilateral market sees only its own loan, so a borrower can pledge well to every lender and still owe far more in total than any of them would accept. Three Arrows Capital told Voyager in 2022 that it "limits its own borrowing to 1x NAV" and would not show its balance sheet; Voyager lent without any way to check ([source and details](./docs/USE-CASE.md#a-cap-on-total-borrowing)).

In Calpix the contract already holds every loan as ciphertext, so it can add them up without anyone reading them. A lender puts an encrypted cap in its terms, and the borrower reads it before accepting.

- A draw that would take the total over the cap pays zero.
- A check reports the loan short while the total is over the cap, even with ample collateral. Repaying any lender cures it; more collateral does not.
- The lender learns one bit per check and no amount. Who the other lenders are is public, like every party's address.

Run on testnet as agreements #3, #4 and #5: lender A's fully covered loan went into a margin call when the borrower drew from lender B, and returned to Active after the borrower repaid B. Limits: the cap sees only Calpix loans in the same token from the same address (PRIVACY.md, threat 14).

## Why checks are sealed

On a public loan anyone can compute the call price in advance. On Calpix a check gives its answer to the two parties only, and a bit goes public when the status has to move.

That does not make silence meaningless. If the lender always acts, a loan that is still Active says its line has not been crossed yet, so an outsider has a ceiling at the lowest price so far. The margin call then shows where the line was. `test_probe_aLenderWhoActsRevealsTheCallPriceOnlyAtTheCrossing` measures both, and the [Leak Lab](https://calpix.unitynodes.com/app/leak) replays it next to a public loan. What an outsider never gets is the line in advance, the size of the loan or the size of the sale. Each party gets six checks per agreement per hour, so neither can probe the other's numbers with a fast series.

## Live on BSC testnet

| Contract | Address |
|---|---|
| CalpixEscrow | [`0x92207D19523E8241c7B1eAcA210FfA191b6022EA`](https://testnet.bscscan.com/address/0x92207D19523E8241c7B1eAcA210FfA191b6022EA) |
| ConfidentialWBNB (cWBNB, ERC-7984 wrapper over WBNB) | [`0x3E20Aa224A3d17317B5D81f669CA7387D2fb4730`](https://testnet.bscscan.com/address/0x3E20Aa224A3d17317B5D81f669CA7387D2fb4730) |
| Zama cUSDCMock, the debt token | [`0xbD875FBC6048461f703691793049Da082CeF9e78`](https://testnet.bscscan.com/address/0xbD875FBC6048461f703691793049Da082CeF9e78) |
| Chainlink BNB/USD | [`0x2514895c72f50D8bd4B4F9b1110F0D6bD2c97526`](https://testnet.bscscan.com/address/0x2514895c72f50D8bd4B4F9b1110F0D6bD2c97526) |
| DemoFeeds, gives each user a price feed they own, for the demo | [`0x1a162E281d63c00e1dD6E96EF7B0Bd860680c55B`](https://testnet.bscscan.com/address/0x1a162E281d63c00e1dD6E96EF7B0Bd860680c55B) |

Both contracts are verified on Sourcify: [CalpixEscrow](https://repo.sourcify.dev/97/0x92207D19523E8241c7B1eAcA210FfA191b6022EA), [DemoFeeds](https://repo.sourcify.dev/97/0x1a162E281d63c00e1dD6E96EF7B0Bd860680c55B). Every agreement below ran through Zama's relayer and KMS, and anyone can decrypt its terms in the app as the public demo auditor.

| Agreement | What it shows | Log |
|---|---|---|
| [#1](https://calpix.unitynodes.com/app/a/1) | Draw, sealed routine check, repay, close | [e2e](./deployments/e2e-bsc-testnet-2026-12-23-v6.log) |
| [#2](https://calpix.unitynodes.com/app/a/2) | Margin call, a zero top-up that does not erase it, cure, second call, liquidation: the lender receives exactly 0.022563 cWBNB | [e2e-liquidation](./deployments/e2e-liquidation-bsc-testnet-2026-12-23-v6.log) |
| [#3](https://calpix.unitynodes.com/app/a/3), [#4](https://calpix.unitynodes.com/app/a/4), [#5](https://calpix.unitynodes.com/app/a/5) | Two lenders and a cap on total borrowing | [e2e-covenant](./deployments/e2e-covenant-bsc-testnet-2026-12-23-v6.log) |
| [#6](https://calpix.unitynodes.com/app/a/6) | The keeper takes a loan from a routine check to liquidation with nobody pressing a button | [e2e-keeper](./deployments/e2e-keeper-bsc-testnet-2026-12-23-v6.log) |

Agreement #19 is one more scripted run, made after `ops/` moved to the current Zama SDK. The other agreements from #12 on are opened by visitors through the [live run](https://calpix.unitynodes.com/app/live). The browser makes the lender and borrower keys, mints and wraps its own test tokens, and signs every step; [`ops/live.mjs`](./ops/live.mjs) is a faucet that sends each pair of fresh addresses test BNB for gas and nothing else. The demo auditor is named in the terms so an outsider can decrypt each step too. Agreements #7 to #11 come from an earlier version in which two wallets on our server signed.

Every transaction, with ratios and links, is in [docs/RUNS.md](./docs/RUNS.md). Gas and FHE cost are in [docs/COSTS.md](./docs/COSTS.md).

## Run it

Needs Foundry 1.7.1 (the version CI pins) and Node 22. The first compile takes three to seven minutes and about 4 GB of RAM, because `via_ir` compiles Zama's host contracts for the tests; after that the 142 tests run in seconds.

```bash
npm ci
forge soldeer install
forge test
```

The tests run with `isolate = true`, so every call is its own transaction, as on chain. CI runs them on every push with Slither, the web type check, lint and build, and a scan of the live transactions for plaintext amounts ([`ci.yml`](./.github/workflows/ci.yml)).

Web app:

```bash
cd web && npm ci && npm run typecheck && npm run dev
```

End to end on BSC testnet: copy `.env.example` to `.env` and fill in three funded testnet keys (about 0.05 tBNB each).

```bash
cd ops && npm ci
set -a && . ../.env && set +a
node e2e.mjs
node e2e-liquidation.mjs
node e2e-covenant.mjs
node e2e-keeper.mjs
node keeper.mjs            # tends all of the lender's agreements; --once, --id N, --every SECONDS
node preflight.mjs mainnet # needs no key
```

The live run needs one small service: `node live-setup.mjs` creates and funds two gas wallets in `.env.live`, and `node live.mjs` (unit in [`ops/systemd/`](./ops/systemd)) hands out gas on localhost, with a limit per address and per day. Its limits have their own tests: `node --test ops/live/limiter.test.mjs ops/live/gate.test.mjs`.

The app is Next.js with wagmi and viem; encryption, private reads and public reveals run in the browser through Zama's `@zama-fhe/sdk` 3.9. The scripts in `ops/` use the same SDK through its ethers adapter and Node transport, so the keeper and the app share one code path to Zama's relayer.

## What we learned about FHEVM

Seven things that cost us time, written up for the next team in [docs/FHEVM-LESSONS.md](./docs/FHEVM-LESSONS.md). The one we did not expect: plain-value operands of an FHE operation are emitted in the clear by the executor, so every scalar a contract multiplies by is public.

## Path to mainnet

The same bytecode runs on BSC mainnet: `ZamaMultiChainConfig` selects Zama's coprocessor for chain 56. [`ops/preflight.mjs`](./ops/preflight.mjs) checks a chain before a deploy; on mainnet today it passes Zama's contracts and the Chainlink feed, and marks three things that do not exist there yet: the two confidential token wrappers (Zama has no wrappers registry on chain 56 and says confidential tokens launch on BNB Chain in 2027) and the escrow itself.

- Deploy: [`script/DeployMainnet.s.sol`](./script/DeployMainnet.s.sol) refuses any chain but 56.
- Keeper: [`ops/keeper.mjs`](./ops/keeper.mjs) runs as a systemd service with a heartbeat, a health timer and webhook alerts ([`ops/systemd/`](./ops/systemd)).
- Incidents: [docs/RUNBOOK.md](./docs/RUNBOOK.md) covers a stalled feed, a stopped keeper, Zama's relayer being down and a leaked key.
- Not done yet: an external audit, interest that accrues, an allowlist of feeds and a second oracle.

The full account, with what was reviewed and what Slither reports, is in [docs/MAINNET.md](./docs/MAINNET.md).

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

## License

BSD-3-Clause-Clear. See [LICENSE](./LICENSE).

The name is from the Nahuatl *calpixqui*, the steward who kept the record of who owed what. No relation to Aztec Network.

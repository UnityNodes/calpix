# Calpix privacy model

What the contract hides, what it shows, who can see what, and which attacks it does and does not stop. Every claim names the test or log that backs it. Contract: [`src/CalpixEscrow.sol`](./src/CalpixEscrow.sol). Tests: [`test/CalpixEscrow.t.sol`](./test/CalpixEscrow.t.sol).

## Actors

| Actor | Can read the book | Can act |
|---|---|---|
| Lender | yes | open, cancel before the draw, check, publish, liquidate, propose or remove an auditor |
| Borrower | yes | accept, pledge, draw, top up, withdraw, repay, check, publish, close, accept or remove an auditor |
| Auditor | yes, while accepted and not expired | check |
| Anyone else | no | settle a result that a party has already published |
| Zama KMS and relayer | decrypts only handles a party asked for, or handles made public | none |
| Deployer | no; the contract has no owner and no admin path | none |

## What is hidden

Principal, collateral, debt, the opening, call and liquidation ratios, the seized and refunded amounts, and the result of every routine check. All are `euint64` or `ebool` handles, shared with `FHE.allow` only to the lender, the borrower and an active auditor (`_share`, `_setPending`).

Tests: `test_stranger_cannotReadBook`, `test_auditor_canReadBook`, `test_sealedCheck_onlyPartiesCanReadTheBit`.

## What is public, and why

| Visible to everyone | Why it cannot be hidden here |
|---|---|
| Lender, borrower and auditor addresses | they sign transactions |
| Collateral and debt token, price feed, cure window, penalty | the contract needs them in the clear to call the tokens and the feed, and to time the window |
| Status and cure deadline | enforcement: a margin call has to start a clock everyone can verify |
| The bit a party publishes to move the status | the KMS signature over it is what lets the contract act |
| That a transaction happened, and when | every chain shows this |

## Threats

### 1. An outsider learns the liquidation price from check results

If each check published its bit, anyone could line the bits up against the public price. `test_probe_publishedBitsBracketTheCallPrice` shows it: 31 published checks from $700 down to $400 bracket the call price between $500 and $510.

Mitigation: a check result is sealed to the parties (`requestCheck` does not make it publicly decryptable). A party calls `publish` only when the result changes the status. `test_probe_sealedBitsLeaveTheCallPriceUnknown` runs the same 31 checks and learns nothing. `test_sealedCheck_publicTranscriptIsTheSameWhetherCoveredOrShort` shows the events of a sealed check have the same shape and size whether the loan is covered or short, and the encrypted comparison takes the same path for either answer.

Residual: when a margin call opens, the world learns the loan crossed its call line somewhere between the price at the last public transition and the price now. Without the size of the debt or the collateral, that still does not tell anyone how much would be sold or at what price a liquidation would follow.

### 2. A party leaks through `publish`

A party can publish a result that changes nothing, for example "covered". That reveals one bit of the party's own agreement, which the party could disclose off chain anyway. The auditor cannot publish (`test_publish_onlyLenderOrBorrower`).

### 3. A stale result is used later

A sealed result must be published within 15 minutes of the check (`SEAL_TTL`, `test_publish_rejectsAStaleSealedResult`) and settled within an hour of publishing (`REQUEST_TTL`, `test_settle_rejectsExpiredRequest`). Any change to collateral or debt cancels a pending check, so a borrower who tops up is not overtaken by an old "short" (`test_repay_cancelsPendingCheckSoBorrowerCanCure`, `test_topUp_curesMarginCall`).

### 4. A forged or replayed decryption

`settle` verifies the KMS signatures with `FHE.checkSignatures` against the stored handle and deletes the pending check before acting. Tests: `test_settle_rejectsForgedResult`, `test_settle_rejectsReplay`, `test_sealedCheck_cannotBeSettledUntilPublished`.

### 5. The lender liquidates a loan that recovered

`liquidate` needs status Liquidatable, which only a published, signed "short" after the cure window can set. At execution it recomputes "still short at the call line?" on ciphertexts and publishes that bit; `settle` seizes only if it is true, otherwise the agreement returns to Active.

### 6. The borrower takes out collateral below the ratio

`withdrawCollateral` releases the amount only if what remains still covers the opening ratio, and only if the borrower holds that much; otherwise it releases zero without reverting, so outsiders cannot tell. Tests: `test_withdraw_releasesExcessButNeverBelowInitialRatio`, `test_withdraw_moreThanHeldReleasesNothing`.

### 7. Overflow in encrypted arithmetic

Ratio checks multiply in `euint128` (collateral × price × 10 000 against debt × 1e8 × ratio). Ratios are clamped at open to 10 000 % and ordered so that liquidation ≤ call ≤ open (`test_open_clampsThresholdsSoCallAndLiquidationNeverExceedInitial`). Repaying more than the debt is capped (`test_repay_overpaymentIsCappedAtDebt`).

### 8. A bad price

The contract refuses answers that are zero, negative, or older than `maxPriceAge` (one day on testnet). Tests: `test_requestCheck_rejectsStalePrice`, `test_price_rejectsNonPositiveAnswer`. On testnet the demo agreement uses `DemoPriceFeed`, whose owner sets the price, so that a margin call can be shown in minutes; production uses Chainlink.

### 9. An auditor who was removed

A removed or expired auditor gets no access to values created afterwards (`test_removeAuditor_stopsAccessToNewState`). Handles already shared stay readable to that auditor: the Zama ACL has no revocation, so access is cut going forward, not backward.

### 10. Metadata

The time of every transaction is public, including sealed checks, so an observer can see how often the lender monitors the loan, but not the answers. Collateral and debt transfers are confidential ERC-7984 transfers: the token contract and the parties are visible, the amount is not.

## What Calpix trusts

- The Zama Protocol: the coprocessors compute correctly and the KMS threshold does not collude to decrypt handles nobody made public.
- The price feed.
- The web app at calpix.unitynodes.com, for encryption in the browser. The code is in [`web/`](./web) and runs locally with `npm run dev` for anyone who does not want to trust the hosted copy.

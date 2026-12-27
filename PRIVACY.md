# Calpix privacy model

What the contract hides, what it shows, who can see what, and which attacks it does and does not stop. Every claim the contract enforces names the test or log that backs it; what it cannot stop is stated as a limit. Contract: [`src/CalpixEscrow.sol`](./src/CalpixEscrow.sol). Tests: [`test/`](./test).

## Actors

| Actor | Can read the book | Can act |
|---|---|---|
| Lender | yes | open, cancel before the draw, check, publish, liquidate, propose or remove an auditor |
| Borrower | yes | accept a hash of the terms, pledge, draw, top up, withdraw, repay, check, publish, close, accept a named auditor or remove one |
| Auditor | yes, while accepted and not expired | nothing in the escrow: the auditor cannot start, replace or publish a check, or move funds (`test_requestCheck_onlyParties`). It can disclose what it reads, see threat 9 |
| Anyone else | no | settle a result that a party has already published |
| Zama KMS and relayer | decrypts only handles a party asked for, or handles made public | none |
| Deployer | no; the contract has no owner and no admin path | none |

## What is hidden

Principal, the fee, collateral, debt, the opening, call and liquidation ratios, and the result of every routine check. All are `euint64` or `ebool` handles, shared with `FHE.allow` only to the lender, the borrower and an active auditor (`_share`, `_shareBit`). The seized and refunded amounts stay with the contract: the lender sees what it received in its own token balance, the borrower sees its refund the same way, and nobody else gets a handle.

Tests: `test_stranger_cannotReadBook`, `test_auditor_canReadBook`, `test_sealedCheck_onlyPartiesCanReadTheBit`.

## What is public, and why

| Visible to everyone | Why it cannot be hidden here |
|---|---|
| Lender, borrower and auditor addresses | they sign transactions |
| Collateral and debt token, price feed, cure window, term, due date, oldest price accepted, penalty | the contract needs them in the clear to call the tokens and the feed, and to time the window and the maturity |
| Status and cure deadline | enforcement: a margin call has to start a clock everyone can verify |
| The bit a party publishes to move the status | the KMS signature over it is what lets the contract act |
| That a transaction happened, and when | every chain shows this |
| Amounts wrapped into or out of a confidential token | wrapping is a public ERC-20 transfer; see threat 11 |

## Threats

### 1. An outsider learns the liquidation price from check results

If each check published its bit, anyone could line the bits up against the public price. `test_probe_publishedBitsBracketTheCallPrice` shows it: 31 published checks from $700 down to $400 bracket the call price between $500 and $510.

Mitigation: a check result is sealed to the parties (`requestCheck` does not make it publicly decryptable). A party calls `publish` only when the result changes the status. `test_sealedCheck_publicTranscriptIsTheSameWhetherCoveredOrShort` shows the events of a sealed check have the same shape and size whether the loan is covered or short, and the encrypted comparison takes the same path for either answer.

What sealing does not do: it does not make silence meaningless. A lender that always acts publishes every short answer, so a loan that stays Active at price P tells an outsider the call price is not above P. This does not depend on the check transaction: the status alone says it. `test_probe_aLenderWhoActsRevealsTheCallPriceOnlyAtTheCrossing` measures it. While the price falls, the outsider has a ceiling that follows the price down and no floor; once the margin call lands, the same $500 to $510 window as with public bits. Only against a lender that never acts do 31 sealed answers give nothing (`test_probe_sealedBitsLeaveTheCallPriceUnknown`). The gain over a public loan is that nobody can read the line in advance: it shows when it is crossed, not before, and without the size behind it.

Residual, stated in full. Each public status move is one inequality that anyone can write down. A margin call at feed price P says "collateral × P / debt was under the call line". A cure says the opposite at its price. A move to Liquidatable without a window says the ratio was under the liquidation line. The observer does not know collateral, debt or either line, so one move fixes none of them. But if the book did not change between two moves, the two prices bracket the call price of that book, exactly as in the probe test. A loan that goes call, cure by price recovery, call again gives a tighter bracket each time. What stays hidden even then: the size of the loan, the size of the collateral, the lines themselves, and so how much would be sold in a liquidation.

### 2. A party leaks through `publish`

A party can publish a result that changes nothing, for example "covered". That reveals one bit of the party's own agreement, which the party could disclose off chain anyway. The auditor cannot publish (`test_publish_onlyLenderOrBorrower`).

### 3. A stale result is used later

A sealed result must be published within 15 minutes of the check (`SEAL_TTL`, `test_publish_rejectsAStaleSealedResult`) and settled within an hour of the request (`REQUEST_TTL`, `test_settle_rejectsExpiredRequest`, `test_slots_anAnswerExpiresAnHourAfterTheRequestNotThePublish`).

The lender and the borrower can each have an answer waiting, so the contract numbers the requests. A "covered" answer older than a settled "short" one cannot clear it, and a "short" answer older than a settled "covered" one cannot bring the call back (`test_slots_anOlderCoveredAnswerCannotUndoANewerMarginCall`, `test_slots_anOlderShortAnswerCannotUndoANewerCure`).

A change to collateral or debt does not cancel a check. An earlier version did cancel, and the borrower could then erase every check with a top-up of zero, which is indistinguishable from a real one on chain. `test_zeroTopUp_cannotCancelAPublishedCheck` and `test_zeroTopUp_cannotCancelASealedCheck` hold that door shut, and the liquidation run on BSC testnet tries it twice before the margin call lands.

The cost: a "short" computed before a real top-up can still be settled after it and open a margin call the book no longer deserves. No funds move on that result. The borrower asks for a fresh check and the status returns to Active (`test_realTopUp_afterAStaleShortCheckIsCuredByAFreshOne`). A seizure never runs on an old answer: `liquidate` recomputes "still short?" at that moment, and while that one request is live the borrower's book is frozen and no other answer can be settled (`test_seizure_freezesTheBookAndTheChecksWhileItIsLive`). If Zama's KMS does not answer within the hour, the request expires and the borrower has at least an hour to top up, repay or check before the lender can start another (`SEIZE_RETRY_AFTER`, `test_seizure_expiresAndLetsTheBorrowerBackIn`, `test_seizure_anUnansweredOneGivesTheBorrowerAnHourBeforeTheNext`).

One thing remains. A borrower that was really covered for a moment can hold that answer for up to an hour and settle it just before the lender's newer "short" one. The loan then starts a new cure window instead of becoming liquidatable. It buys at most one window per check that truly came back covered (`test_slots_aHeldCoveredAnswerBuysAtMostOneNewCureWindow`).

### 3a. A party parks a check to block the other

The lender and the borrower each have their own pending check, and the seizure and the close request have theirs. Neither party can replace, delay or publish the other's (`test_slots_aBorrowerCannotKeepTheLenderFromCallingAMaturedLoan`, `test_slots_aLenderCannotKeepTheBorrowerFromCuring`, `test_slots_aPartyPublishesOnlyItsOwnCheck`, `test_closeRequest_cannotBlockTheLendersCheckOrLiquidation`).

An earlier version had one shared slot with a five-minute hold. A borrower could renew that hold all hour and keep the lender from ever calling a matured loan. An internal review found it on 27 December 2026; separate slots replaced it.

### 3b. The lender changes the terms before the borrower accepts

The lender picks the tokens, the feed and the sealed numbers. `accept` takes a hash over all of them, including the six ciphertext handles and the proposed auditor, and reverts if anything differs from what the borrower read (`test_accept_rejectsTermsTheBorrowerDidNotSee`). `acceptAuditor` names the auditor and the end of the mandate for the same reason (`test_auditor_needsBorrowerConsent`). The tokens must be on the list fixed when the contract was deployed (threat 15). The feed is free: the borrower has to look at its address, and the app shows who owns a demo feed.

### 4. A forged or replayed decryption

`settle` verifies the KMS signatures with `FHE.checkSignatures` against the stored handle and deletes the pending check before acting. Tests: `test_settle_rejectsForgedResult`, `test_settle_rejectsReplay`, `test_sealedCheck_cannotBeSettledUntilPublished`, `test_seizure_rejectsAForgedAnswer`, `test_close_rejectsAForgedOrExpiredAnswer`.

### 5. The lender liquidates a loan that recovered

`liquidate` needs status Liquidatable. Two published, signed bits can set it: "short at the call line" once the cure window has run out, or "short at the liquidation line", which skips the window (`test_liquidationCheck_belowLiquidationLineSkipsCureWindow`). A borrower in Liquidatable can still top up and ask for a call check that returns the loan to Active (`test_liquidatable_borrowerCanTopUpAndReturnToActive`). At execution it recomputes "still short?" on ciphertexts, against the line that applies: the call line once a cure window has run out, the liquidation line otherwise. It publishes that bit, and `settleSeize` seizes only if it is true. If it is false the agreement returns to Active. When only the liquidation line was tested during a margin call, it goes back to that margin call with the same deadline (`test_seizure_abortedAtTheLiquidationLineKeepsTheMarginCall`). So a single dip under the liquidation line does not leave the lender a standing right to seize after the price recovers (`test_liquidate_aTouchOfTheLiquidationLineDoesNotSeizeOnceThePriceIsBackAboveIt`, `test_liquidate_aTouchDuringAMarginCallKeepsTheCureWindow`).

### 6. The borrower takes out collateral below the ratio

`withdrawCollateral` releases the amount only if what remains still covers the opening ratio, and only if the borrower holds that much; otherwise it releases zero without reverting, so outsiders cannot tell. It also releases zero while the borrower is over that loan's cap, and reverts after the due date, when only repaying and closing returns collateral. Tests: `test_withdraw_releasesExcessButNeverBelowInitialRatio`, `test_withdraw_moreThanHeldReleasesNothing`, `test_withdraw_releasesNothingWhileTheBorrowerIsOverTheCap`, `test_withdraw_isRefusedOnceTheLoanIsPastDue`.

### 7. Overflow in encrypted arithmetic

Ratio checks multiply in `euint128` (collateral × price × 10 000 against debt × 1e8 × ratio). The principal is capped at 2^62 units and the fee at the principal, so their sum cannot wrap (`test_open_capsPrincipalAndFee`). Token decimals may differ by at most five places and are scaled in the clear (`test_decimals_eightDecimalCollateralIsPricedLikeSixDecimal`, `test_decimals_rejectsAGapTheMathCannotHold`). Ratios are clamped at open to 10 000 % and ordered so that liquidation ≤ call ≤ open (`test_open_clampsThresholdsSoCallAndLiquidationNeverExceedInitial`, `test_open_clampsRatiosAndKeepsLiquidationUnderCall`). A pair with a five-place gap and the scaled token on the collateral side stops pricing above about $184, because the scaled price no longer fits 64 bits; cWBNB and cUSDC have the same decimals and are not affected. Repaying more than the debt is capped (`test_repay_overpaymentIsCappedAtDebt`).

### 8. A bad price

The contract refuses answers that are zero, negative, or older than the age written into that agreement's terms, at most one day (`test_requestCheck_rejectsStalePrice`, `test_price_rejectsNonPositiveAnswer`, `test_price_rejectsNegativeAndOversizedAnswers`, `test_open_rejectsMissingTermOrLoosePriceAge`). There is no second oracle: if the feed stops, checks stop until it answers again.

On testnet a demo agreement uses a `DemoPriceFeed` whose owner sets the price, so that a margin call can be shown in minutes. Each user gets their own from the `DemoFeeds` factory (`test_factory_givesEachCallerTheirOwnFeed`). Whoever owns the feed can move the loan to liquidation at will; the agreement page names the owner. Production uses Chainlink.

### 9. An auditor who was removed

A removed or expired auditor gets no access to values created afterwards (`test_removeAuditor_stopsAccessToNewState`). Handles already shared stay readable to that auditor: the Zama ACL has no revocation, so access is cut going forward, not backward.

Reading is not the limit of what a reader can do. Anyone the ACL allows on a handle can call the ACL directly to pass that handle on to another address, or to mark it publicly decryptable. That holds for the lender, the borrower and the auditor alike, and the escrow cannot prevent it; it is the on-chain form of a reader showing the numbers to someone else. Such a disclosure moves no funds and no status: `settle` accepts only a result that a party published through the escrow. So accepting an auditor means trusting it with the whole book for good, which is why only the borrower can accept one.

### 10. Metadata

The time of every transaction is public, including sealed checks, so an observer can see how often the lender monitors the loan, but not the answers. Collateral and debt transfers are confidential ERC-7984 transfers: the token contract and the parties are visible, the amount is not.

Three things in this class are worse than timing, and Calpix does not hide them.

- The relationship. The two addresses of an agreement are public, so anyone who knows whose they are knows that this lender funds this borrower.
- The status as a credit signal. `MarginCall` and `Liquidatable` next to a known address say the borrower is under stress. No number leaks, but the fact can move counterparties. Using a fresh address per loan breaks the link to the firm; the app leaves that to the user.
- The relayer. Decryption requests go through Zama's relayer, which sees which address asks to decrypt which handle and when. It does not see plaintext.

### 11. Wrapping

Calpix hides amounts inside confidential tokens. Getting in and out is public: wrapping 0.05 BNB into cWBNB is an ordinary transfer of 0.05 WBNB, and unwrapping shows the amount again. A desk that wraps exactly its collateral one block before pledging has told the world its collateral. Wrap ahead of time, in amounts that do not match one loan, and keep a working balance in the confidential token.

The same holds on the way out. A lender that unwraps or sells seized collateral right after a liquidation shows how much it seized.

### 12. A draw that paid nothing

The lender does learn the outcome: the confidential token lets both ends of a transfer read the amount that moved, so the lender sees whether its principal left. That is its own money, but with a cap in the terms it is also one answer about the cap.

If collateral does not cover principal plus fee at the opening ratio, `draw` pays zero and charges no fee, without reverting (`test_draw_paysNothingWhenCollateralIsShort`, `test_draw_mustCoverPrincipalPlusFee`, `test_fee_isNotChargedWhenNothingWasPaidOut`). Outsiders cannot tell. The agreement is Active with zero debt, and the lender can no longer cancel it; the borrower closes it and takes the collateral back. A borrower can waste a lender's agreement this way at the price of gas.

### 13. Maturity

After the due date an unpaid loan counts as short at the call line whatever the price (`test_maturity_unpaidDebtIsShortEvenWhenFullyCovered`), so the lender can open a margin call and, after the cure window, liquidate. The due date is public; whether anything is still owed is not, until that bit is published.

### 14. A cap on total borrowing

A lender may set an encrypted cap on everything the borrower owes in Calpix in the same loan token, across all lenders. The contract keeps that total as a ciphertext that only it and the borrower can read. A draw that would pass the cap pays zero, and a later check reports the loan short while the total is above the cap, even if the collateral is ample.

What the lender learns: one bit per check, "the total is above my cap". It knows its own loan, so the bit tells it whether the borrower's other loans exceed the cap minus its own. As the borrower repays this lender the comparison point moves, so a lender that checks often can bracket the other loans the same way published bits bracket a call price (threat 1). The cap cannot be changed after the borrower accepts, and the borrower reads it before accepting.

What the public learns: nothing new in a single agreement. Across agreements the timing can be read: a margin call on one loan right after a draw on another, with no price move, suggests a cap. Whether an agreement has a cap at all is not visible; "no cap" is an encrypted maximum value.

A lender with several agreements, each with its own cap, gets one comparison point per agreement, so every cap the borrower accepts is a probe of its total. A lender cannot make such a point alone: a check needs an Active agreement, which needs the borrower to accept the terms and draw the loan. The borrower reads each cap before accepting and can refuse. Each party may request at most six checks per agreement per hour (`CHECKS_PER_HOUR`, `CHECK_WINDOW`); a seventh reverts with `CheckLimit`. The lender and the borrower have separate budgets, so a lender that spends its checks cannot stop the borrower from checking to cure. The lender can read the result of a check the borrower requested, so the borrower's own checks also inform the lender, up to twelve results an hour between the two. The window is fixed, not rolling: the check that opens a window counts, so a party can spend five more at the end of that window and six at the start of the next: the worst case is eleven bits in a few minutes, then six an hour. Closing, liquidation and settlement are not counted. The keeper in `ops/` checks every fifteen minutes by default and keeps two checks an hour in reserve.

A breach is an event of default. More collateral does not cure it, only repaying some lender does, and if the breach outlasts the cure window the loan can be liquidated with the penalty even though it is fully covered. Once the lender has started the seizure, the answer computed at that moment stands: repaying another lender after `liquidate` does not undo it, the same way a top-up is refused once a seizure is live.

The total is kept in 128 bits and "no cap" is the largest 64-bit value, so a borrower whose loans sum past 2^64 units would breach a loan with no cap. With a principal limit of 2^62 units per loan that takes two to four loans of about 4.6 trillion USDC each, since the fee counts too.

A liquidation removes the whole debt of that loan from the total, including any part the collateral did not cover. That shortfall is then owed off chain and no longer counts toward other lenders' caps.

What the cap does not see: loans outside Calpix, loans in another token, and loans taken from another address. A borrower with a second address escapes it, so the lender has to know which addresses belong to the firm, as it does off-chain. This pulls against threat 10: a fresh address per loan hides the firm and also hides its other loans from the cap. A borrower whose lenders use caps has to borrow from one known address.

Tests: `test_covenant_drawPaysNothingWhenTotalBorrowingWouldExceedTheCap`, `test_covenant_borrowingElsewhereOpensAMarginCallOnACoveredLoan`, `test_covenant_repayingAnotherLenderCuresTheCall`, `test_covenant_toppingUpCollateralDoesNotCureABreach`, `test_covenant_onlyTheBorrowerReadsTheTotal`, `test_covenant_capIsReadByThePartiesOnly`, `test_covenant_auditorReadsTheCap`, `test_covenant_aStartedSeizureIsFinalEvenIfAnotherLoanIsRepaid`, `test_covenant_aLoanInAnotherTokenIsNotCounted`, `test_probe_aLenderCannotTestTheTotalWithoutTheBorrowerAcceptingAndDrawing`, `test_budget_aSeventhCheckInAnHourIsRefused`, `test_budget_theBorrowerKeepsItsOwnChecksToCure`, `test_budget_refillsAfterTheWindow`, `test_budget_isPerAgreement`.

### 15. A token contract that lies

The escrow can use every ciphertext of every agreement, so it must never compute on a handle it was tricked into accepting. An earlier version trusted whatever handle a token returned from a transfer. Anyone could open an agreement with a token of their own that returned another loan's handle, and read that loan's numbers as their own collateral. An internal review found it on 27 December 2026, on testnet, before any outside report. It never allowed taking tokens held for another agreement.

Two independent checks close it. The tokens an agreement may use are fixed in the constructor (`isListedToken`, `test_isolation_anUnlistedTokenCannotOpenALoan`). And the escrow accepts a returned amount only if the token itself has access to it, which ERC-7984 tokens grant themselves for every transfer (`_own`, `test_isolation_aTokenCannotFeedAnotherLoansNumbersIntoTheEscrow`). A handle passed in directly needs a proof or the caller's own access (`test_isolation_aBorrowedHandleIsRefusedAsAnInputWithoutAProof`).

## Who can do what

`CalpixEscrow` has no owner, no admin key, no pause and no upgrade path. Nobody outside an agreement can change its terms, move its funds or read its numbers.

| Role | Can | Cannot |
|---|---|---|
| Lender | open terms; check; publish its own answer; liquidate once the loan is Liquidatable; propose or remove an auditor | change terms after the borrower accepts; take collateral without a KMS-signed short answer; read the borrower's total borrowing |
| Borrower | accept a hash of the terms; post and withdraw collateral above the opening line; draw; repay; check; ask to close; accept or remove an auditor | withdraw below the opening line; cancel a published check with a zero top-up; block, delay or publish the lender's check |
| Auditor | read the book and the cap while its mandate lasts | check, publish or move funds; become auditor without the borrower's consent |
| Anyone else | see status, parties, tokens, feed and timing; settle a published answer with the KMS proof | read any amount; settle with a forged or replayed proof |
| Demo feed owner (testnet only) | set the price of its own feed | touch any feed it did not create; the agreement page names the owner |
| Zama coprocessors and KMS | compute on and decrypt handles, as the protocol allows | decrypt a handle that was not made public or shared, unless the KMS threshold colludes (see below) |

## Red team: what we tried

Each row is an attack we ran, in a test or live on testnet, and what stopped it.

| Attack | Result | Proof |
|---|---|---|
| Line up check bits against the price to find the call price | Works if every check is public: $500 to $510 after 31 checks. On Calpix an outsider has a ceiling only, until the margin call itself shows the crossing | `test_probe_publishedBitsBracketTheCallPrice`, `test_probe_aLenderWhoActsRevealsTheCallPriceOnlyAtTheCrossing` |
| Open a loan with a token that returns another loan's ciphertext | Worked on the version before 27 December 2026. Now refused twice over | `test_isolation_aTokenCannotFeedAnotherLoansNumbersIntoTheEscrow`, `test_isolation_anUnlistedTokenCannotOpenALoan` |
| Tell covered from short by the shape of a sealed check | Same events and data length either way | `test_sealedCheck_publicTranscriptIsTheSameWhetherCoveredOrShort` |
| Borrower posts zero collateral to wipe a pending check before it is published, and again after | Check stands; margin call lands | `test_zeroTopUp_cannotCancelASealedCheck`, `test_zeroTopUp_cannotCancelAPublishedCheck`, live on agreement #2 |
| Park checks to block the other side's check or a liquidation | Worked on the version before 27 December 2026. Now each side has its own slot | `test_slots_aBorrowerCannotKeepTheLenderFromCallingAMaturedLoan`, `test_slots_aLenderCannotKeepTheBorrowerFromCuring`, `test_liquidate_cannotBeBlockedByAParkedCheck` |
| Lender swaps the terms or the auditor before the borrower accepts | Accept fails on the terms hash | `test_accept_rejectsTermsTheBorrowerDidNotSee`, `test_auditor_needsBorrowerConsent` |
| Settle with a forged answer or replay an old proof | Rejected by the KMS signature check | `test_settle_rejectsForgedResult`, `test_settle_rejectsReplay` |
| Liquidate a loan whose price recovered after the call | Seizure aborts, loan returns to Active | `test_liquidate_abortsWhenPriceRecovered` |
| Withdraw collateral below the opening line, or more than is held | Releases nothing | `test_withdraw_releasesExcessButNeverBelowInitialRatio`, `test_withdraw_moreThanHeldReleasesNothing` |
| Lender probes the borrower's total borrowing with a throwaway agreement | Needs the borrower to accept and draw | `test_probe_aLenderCannotTestTheTotalWithoutTheBorrowerAcceptingAndDrawing` |
| Rapid checks to narrow a hidden number | Seventh check in an hour reverts; borrower keeps its own budget | `test_budget_aSeventhCheckInAnHourIsRefused`, `test_budget_theBorrowerKeepsItsOwnChecksToCure` |
| A stranger or a removed auditor reads the book | Not allowed by the ACL; a removed auditor keeps only what was already shared | `test_stranger_cannotReadBook`, `test_removeAuditor_stopsAccessToNewState` |
| Find any agreed amount in the chain data of the live runs | None of 18 known amounts appears in calldata, event data or topics of 71 escrow transactions | [`scripts/scan-plaintext.mjs`](./scripts/scan-plaintext.mjs), run in CI |

## What Calpix trusts

- The Zama Protocol: the coprocessors compute correctly and the KMS threshold does not collude to decrypt handles nobody made public.
- The price feed and the two tokens named in the terms.
- The web app at calpix.unitynodes.com, for encryption in the browser. The code is in [`web/`](./web) and runs locally with `npm run dev` for anyone who does not want to trust the hosted copy.

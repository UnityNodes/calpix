# Who Calpix is for

Part of the [Calpix README](../README.md).

## A cap on total borrowing

Each lender in a bilateral market sees only its own loan. A borrower can pledge well to every lender and still owe far more in total than any of them would accept. Off-chain, whoever adds up the loans sees all of them. A proof from the borrower does not close the gap either: a borrower that is over the limit can refuse to give one.

In Calpix the contract already holds every loan as ciphertext, so it can add them up without anyone reading them. A lender puts an encrypted cap in its terms: the most this borrower may owe, in this loan token, to all Calpix lenders together. The borrower reads the cap before accepting. From then on:

- A draw that would take the total over the cap pays zero, the same silent refusal as a draw without enough collateral.
- A check reports the loan short while the total is over the cap, even if the collateral is ample. The same margin call, cure window and liquidation follow. More collateral does not cure it; repaying any lender does.
- The lender learns one bit per check. It never gets the total or what any other lender lent; who the other lenders are is public, like every party's address. Outsiders see the usual status bit, which does not say whether a cap or the price caused it; a margin call with no price move suggests a cap.

"No cap" is an encrypted maximum value, so whether a loan has a cap is itself hidden. The limits are stated in [PRIVACY.md](../PRIVACY.md), threat 14: the cap counts only Calpix loans in the same token from the same borrower address, and a lender that checks often can narrow down the borrower's other loans.

This is the promise Three Arrows Capital made to Voyager in 2022. Voyager's special committee report records that 3AC said it "limits its own borrowing to 1x NAV" and "does not provide financials to lenders because there was a prior incident in which they gave their balance sheet to BlockFi, who used information gleaned from the financial document to decipher 3AC's trading strategies and copied them" ([report](https://cases.stretto.com/public/x193/11753/PLEADINGS/1175302142380000000066.pdf), Exhibit A, p. 38 of 70). Voyager lent without seeing that limit. The same report lists more than twenty other lenders to 3AC (section 9). The borrower offered a cap on its total borrowing and gave privacy as the reason it could not prove it. A Calpix cap is that promise, checked by the contract, with no balance sheet shown to anyone.

It would only have caught loans held in the same contract; 3AC borrowed off chain and mostly unsecured. No lender has told us it would use this. That part is our assumption.

## Who it is for

Desks that lend to each other against crypto collateral: market makers, funds, credit desks.

Today these loans run off-chain. A custodian or a tri-party agent holds the collateral and people check the ratio, so the rule is as good as the agent. We think one reason keeps the loans off public chains: there, every amount, every ratio and the exact liquidation price would be visible, and a large position becomes a target. That is a reason these desks do not use a contract, not a pain they feel today.

Calpix removes that reason. The contract holds the collateral and enforces the rule, and only the parties, and an auditor the borrower accepts, can read the numbers. We have not interviewed a desk; the claim that they would move is ours.

Who would buy it, by name of the kind of firm. None of these is a customer or a partner; they show the market exists and how it works today.

- Custodians that run tri-party collateral, such as Ceffu. Its [Collateral Management](https://www.ceffu.com/blog/Introducing-Ceffu-Collateral-Management-Secure-Infrastructure-for-Institutional-Digital-Asset-Lending) product keeps a borrower's collateral in a segregated wallet for a bilateral loan and moves it on instructions under the loan terms. The rule is enforced by the custodian. Calpix is the same arrangement with the rule enforced by a contract and the numbers still private.
- Credit desks that lend against crypto, such as Two Prime. One of its facilities to a listed borrower, as [reported from the borrower's filing](https://cryptoslate.com/?p=547629), opens at 174% collateral, calls at 153%, liquidates at 143% and gives 12 hours to add collateral. We use those terms as the template: the three lines are the defaults in the Calpix form. They are public only because the borrower is a listed company and had to file them; on a public chain every borrower's lines would be readable live, next to the collateral.
- Their borrowers: market makers and treasuries that pledge inventory and do not want size or distance to a call visible.

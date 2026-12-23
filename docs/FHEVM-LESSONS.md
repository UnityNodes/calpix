# What we learned about FHEVM

Notes for anyone building on the Zama Protocol. Part of the [Calpix README](../README.md).

Things that were not obvious from the docs, each with the test or transaction that shows it.

- **Scalar operands are public.** `FHE.op(encrypted, plain)` sends the plain value to Zama's executor ([`0x24f6…Ece08`](https://testnet.bscscan.com/address/0x24f6bBCd97E2FE90E43cb9C32B89A9828d8Ece08)), and its event carries that value in clear. Our plaintext scanner found `1000000` in every `open`: it is `MAX_RATIO_BPS`, the cap on the encrypted thresholds. Every scalar in `CalpixEscrow` is a constant, a price or a public term, so nothing secret goes this way; the scanner in CI would flag a known amount if one did.
- **A decrypted bit is an oracle.** One bit per check, lined up against a public price, finds the call price in 31 checks (`test_probe_publishedBitsBracketTheCallPrice`). Hence sealed checks, publishing only when the status must move, and six checks per party per hour (`test_budget_*`).
- **Fail without reverting.** A revert on "not enough collateral" would publish the comparison. A failed draw pays zero through `FHE.select` instead (`test_draw_paysNothingWhenCollateralIsShort`), and a sealed check leaves the same events whether the loan is covered or short (`test_sealedCheck_publicTranscriptIsTheSameWhetherCoveredOrShort`).
- **ACL grants cannot be taken back.** A removed auditor keeps the handles it was given. Calpix gives every new value a fresh handle shared only with the current parties (`test_removeAuditor_stopsAccessToNewState`, `test_auditor_losesAccessToNewStateAfterMandateEnds`).
- **Public decryption is a two-step protocol.** The contract asks, the KMS signs off chain, anyone brings the proof back. `settle` checks the signature, rejects replays and expires old requests (`test_settle_rejectsForgedResult`, `test_settle_rejectsReplay`, `test_settle_rejectsExpiredRequest`).
- **Encrypted arithmetic wraps silently.** Ratio maths runs in `euint128` and the borrower's total across lenders is kept in 128 bits, so sums cannot overflow at the sizes the contract allows ([PRIVACY.md](../PRIVACY.md), threats 7 and 14).
- **HCU is the real budget.** Measured per resulting value in `test_hcu_perValueCosts`: debt after a draw 3.38 M, a call check 2.62 M with the cap included, collateral after a withdrawal 2.83 M.

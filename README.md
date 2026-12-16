# Calpix

Confidential bilateral collateral escrow on BNB Smart Chain, built on the Zama Protocol (FHE).

A lender and a borrower open one agreement. Collateral, debt and the LTV thresholds are encrypted. The contract itself enforces the initial ratio on draw and withdrawal, opens a margin call with a cure window, and liquidates only what covers the debt plus penalty. The public sees one bit per check: covered or short. Lender, borrower and an auditor the borrower accepted can decrypt the book.

Named after the *calpixqui*, the Aztec steward who collected tribute and kept the record of who owed what.

## Status

Work in progress for the BNB Privacy Hackathon (Zama track). Contracts and tests only; not deployed yet.

## Run the tests

```bash
npm ci
forge soldeer install
forge test
```

Tests run with `isolate = true`, so every call is its own transaction, as on chain.

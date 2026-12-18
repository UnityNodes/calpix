# Calpix

Confidential bilateral collateral escrow on BNB Smart Chain, built on the Zama Protocol (FHE).

A lender and a borrower open one agreement. Collateral, debt and the LTV thresholds are encrypted. The contract itself enforces the initial ratio on draw and withdrawal, opens a margin call with a cure window, and liquidates only what covers the debt plus penalty. A check is read by the parties first; the public learns one bit only when a party publishes it to move the status (margin call, cure, liquidation). Lender, borrower and an auditor the borrower accepted can decrypt the book.

Named after the *calpixqui*, the Aztec steward who collected tribute and kept the record of who owed what.

## Status

Work in progress for the BNB Privacy Hackathon (Zama track). Live on BSC testnet: CalpixEscrow `0xef6d39940286D04d84E46363e900695BbFC2C4b3`, app at https://calpix.unitynodes.com.

## Run the tests

```bash
npm ci
forge soldeer install
forge test
```

Tests run with `isolate = true`, so every call is its own transaction, as on chain.

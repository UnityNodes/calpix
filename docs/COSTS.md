# Cost

Gas, FHE cost and decryption times. Part of the [Calpix README](../README.md).

Gas on BSC testnet, from the run logs in [`deployments/`](../deployments):

| Call | Gas |
|---|---|
| open | 1.50 to 1.54 M |
| accept | 0.06 M, or 0.33 M with an auditor |
| postCollateral | 0.71 to 0.76 M |
| draw | 0.94 to 1.00 M |
| repay | 0.82 to 0.85 M |
| requestCheck | 0.39 to 0.48 M |
| publish | 0.11 M |
| settle a call | 0.38 M |
| request a close | 0.20 M |
| settle a close | 0.86 to 0.88 M |
| liquidate | 0.71 M |
| settle a liquidation | 1.34 M |

FHE cost per resulting value, measured with fhevm-forge `getHCU` in `test_hcu_perValueCosts`: debt after draw 3.38 M HCU, collateral after a withdrawal 2.83 M, a call or liquidation bit 2.62 M. The whole test suite runs with the HCU limits switched on.

Zama's relayer decrypted a published bit in 2.3 to 8.6 seconds; reading a sealed bit privately took 4.5 to 12.9 seconds.

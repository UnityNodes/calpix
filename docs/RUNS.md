# Live runs on BSC testnet

Every address, agreement and transaction behind the claims in the [README](../README.md).

| Contract | Address |
|---|---|
| CalpixEscrow | [`0x92207D19523E8241c7B1eAcA210FfA191b6022EA`](https://testnet.bscscan.com/address/0x92207D19523E8241c7B1eAcA210FfA191b6022EA) |
| ConfidentialWBNB (cWBNB, ERC-7984 wrapper over WBNB) | [`0x3E20Aa224A3d17317B5D81f669CA7387D2fb4730`](https://testnet.bscscan.com/address/0x3E20Aa224A3d17317B5D81f669CA7387D2fb4730) |
| Zama cUSDCMock, the debt token | [`0xbD875FBC6048461f703691793049Da082CeF9e78`](https://testnet.bscscan.com/address/0xbD875FBC6048461f703691793049Da082CeF9e78) |
| Chainlink BNB/USD | [`0x2514895c72f50D8bd4B4F9b1110F0D6bD2c97526`](https://testnet.bscscan.com/address/0x2514895c72f50D8bd4B4F9b1110F0D6bD2c97526) |
| DemoFeeds, gives each user a price feed they own, for the demo | [`0x1a162E281d63c00e1dD6E96EF7B0Bd860680c55B`](https://testnet.bscscan.com/address/0x1a162E281d63c00e1dD6E96EF7B0Bd860680c55B) |

The source of both contracts is verified on Sourcify: [CalpixEscrow](https://repo.sourcify.dev/97/0x92207D19523E8241c7B1eAcA210FfA191b6022EA), [DemoFeeds](https://repo.sourcify.dev/97/0x1a162E281d63c00e1dD6E96EF7B0Bd860680c55B).

The agreements below ran through the real Zama relayer and KMS on 2026-12-23. Full logs: [`deployments/e2e-bsc-testnet-2026-12-23-v6.log`](../deployments/e2e-bsc-testnet-2026-12-23-v6.log), [`deployments/e2e-liquidation-bsc-testnet-2026-12-23-v6.log`](../deployments/e2e-liquidation-bsc-testnet-2026-12-23-v6.log), [`deployments/e2e-covenant-bsc-testnet-2026-12-23-v6.log`](../deployments/e2e-covenant-bsc-testnet-2026-12-23-v6.log). Earlier addresses of the contract are in [`deployments/bsc-testnet.json`](../deployments/bsc-testnet.json); their runs are the older logs in [`deployments/`](../deployments).

**Agreement #1, repaid and closed.** $5 and a $0.05 fee against 0.03 cWBNB on Chainlink. A routine check stays sealed and the status stays Active; the borrower repays $5.05; close returns the collateral.
[open](https://testnet.bscscan.com/tx/0x8a4a9e772b431023d2ee2733a6ea0b6067bd0d062c472ba77ff2d364ca87040a) ·
[accept](https://testnet.bscscan.com/tx/0x40f9c58e8259304da6304e67659b31352ef668b1ba7c99215a0e4d6597acb173) ·
[collateral](https://testnet.bscscan.com/tx/0x193177033adf1e9a8020331faba591a376ec5f32ea98448decde768440583eec) ·
[draw](https://testnet.bscscan.com/tx/0x1fc03bfe13da02e82c55748f0af6112a90029e22b9d15c1480ba2753cf7d9363) ·
[private check](https://testnet.bscscan.com/tx/0x75ca6d68262865a19ee26eef8fcbda049105f3da705b4b74852e34a2b1d09c85) ·
[repay](https://testnet.bscscan.com/tx/0x3736928fb8cddc822053f665f3767282b557f7cbc01373366902f7d788f24d46) ·
[close](https://testnet.bscscan.com/tx/0xb62e979828d0643c4921b96b722f766ef938a821247d4df265e26f2d3c7cfd45) ·
[settle](https://testnet.bscscan.com/tx/0x8eb143647ff746e2823d55e1a6fa8c9a1ef432795f52f425227f680fc1480fa5)

**Agreement #2, a dodge that fails, margin call, cure, liquidation.** $10 and a $0.10 fee against 0.03 cWBNB at $600 with a 120-second cure window, on a demo feed. Ratios are collateral value over the debt of $10.10.

| Step | Price | Ratio (parties only) | Public bit | Transactions |
|---|---|---|---|---|
| Draw, routine check | $600 | 178.2% | none | [draw](https://testnet.bscscan.com/tx/0x85a145b52c05cb54371871b1e5c3fcbed68ebea648e711fa48a088fa4b91040a), [private check](https://testnet.bscscan.com/tx/0xdc5f69e6f1fe7b61f874706ccf7eadd66b2d148f50debbd9916f5d5ba044aa19) |
| Borrower posts zero twice to erase the check; margin call lands anyway | $500 | 148.5% | short | [check](https://testnet.bscscan.com/tx/0xe577398d1073c4e6d9848cfce291abd5fef0dde73aaaf5be83d41be1e20ead0d), [zero top-up](https://testnet.bscscan.com/tx/0xac836d651d09d6b23ecf3b6bb0a288fd355c6a334687865b532006f4199cf5e2), [publish](https://testnet.bscscan.com/tx/0x097059d156ef16271feba2f3e37e29e3a24be5c3f0506d39f4737756341ae8c0), [zero top-up](https://testnet.bscscan.com/tx/0xfe8cf6ceb25052a119757f17353b01d1b3f66a9c97982f8b85a19ee29df8f232), [settle](https://testnet.bscscan.com/tx/0x7803ebc6ccf37bc48d9f0a00e59fcad976dc9199d882b782973d6e52772ee4a9) |
| Top-up, cure | $500 | 158.4% | covered | [top-up](https://testnet.bscscan.com/tx/0xc0fb13220b19c20c918bc69cb12f506e30ab6f2e8d8a89a0f1a931fa7fc36606), [check](https://testnet.bscscan.com/tx/0x076c54211d33ea2929af7bbdc27dcb5d4425330bd86db37345ac6cdb5ced82a3), [publish](https://testnet.bscscan.com/tx/0xb5e174305bd1c90187d93292c79dee92cbbe1d0f35e4b0dd4192ed61e5f2c87d), [settle](https://testnet.bscscan.com/tx/0x65d6ffdd5c41fa5331bc791eba965207214ae772af34e73a93cf9130ee7b58db) |
| Second call | $470 | 148.9% | short | [check](https://testnet.bscscan.com/tx/0x2f560189fa616097810a07ef8d961db7d16cd44e1a3a7a5d7b5d5c117beec9a3), [publish](https://testnet.bscscan.com/tx/0x1788c1cc19d5e93f16f4d78c2b5b9f434455bfb9b5f1a00c336c0d5e3d5f0f90), [settle](https://testnet.bscscan.com/tx/0x0a1a401d10fa2e9323366ee75136535dc42c770f46e56c09451422e32d4525fe) |
| Window closed | $470 | 148.9% | short | [check](https://testnet.bscscan.com/tx/0x38a6391cbd42d2edf36a563095756cded4d91e41df8c26736447b0f8b8336c0c), [publish](https://testnet.bscscan.com/tx/0xcb7144fd042886d71783533b445f68625545e2fe7df87034f0e9144bc5770010), [settle](https://testnet.bscscan.com/tx/0xcd70420e3eb9556b1e5a2d73afd5a99768bafd70f1d05e85e5eeaa6539c51888) |
| Liquidation | $470 | 148.9% | short | [liquidate](https://testnet.bscscan.com/tx/0x032361f5c34db44eb77e4ecbbe80e6ed81b648df223fbffdc5959b1210959d25), [settle](https://testnet.bscscan.com/tx/0xf72a6473dc379dd335f07843cc9604894601b117b2f1938753efd27ca8cb81da) |

The lender received exactly 0.022563 cWBNB (10.10 × 1.05 / 470) and the borrower got the remaining 0.009437 back; the script checks both balances by decrypting them.

**Agreements #3, #4 and #5, two lenders and a cap on total borrowing.** Lender A and lender B are different wallets (B is the wallet that plays the auditor in the other runs). #3 and #4 are $5 against 0.02 cWBNB at $600, covered at 240% throughout; #5 is a $1 loan against 0.005 cWBNB that the cap refuses, so it pays nothing. The price never moves. The second column is what only the borrower can decrypt.

| Step | Borrower's total | What lender A learns | Transactions |
|---|---|---|---|
| Lender A lends $5 with a cap of $8 on total borrowing | $5 | Routine check: covered, nothing published | [open](https://testnet.bscscan.com/tx/0x20fad62734783c6a9eb600b72f0c6659d9383f0895b2b2ff9deaf87badb3cead), [draw](https://testnet.bscscan.com/tx/0xd312e2592e889dcbe70e0fe395e755784c889223a378510de94ecf015641bde5), [private check](https://testnet.bscscan.com/tx/0xd8cec0e31af4762d2a3f8d0f9cbf518d2a7369d8dcda1d8b14732d2c4b544d2a) |
| Lender B lends $5, no cap | $10 | Nothing | [open](https://testnet.bscscan.com/tx/0x65e92b571f40c8d2df3786d2f8f240f5cf1b1d0e04765af0e78717d3716f0024), [draw](https://testnet.bscscan.com/tx/0x386143a997398c162b9d3bf27de560e5d1ad6d0f096f1137b4bb782ece4fdf8a) |
| A checks again | $10 | One bit: short. Margin call, although A's collateral is at 240% | [check](https://testnet.bscscan.com/tx/0x4324f55d617bbfd65f520186faf6dafd9d1bbd53f23ceb5342247b27d5c31ada), [publish](https://testnet.bscscan.com/tx/0x03e6c8d21f6bdf01b124b847d54fce5b576f3f9eea51adc77eb9dee04ee5a47d), [settle](https://testnet.bscscan.com/tx/0x0244d5e5bf90fd4f5ece347cd75802b7f5e469e4651be0719c9854a64ef9c133) |
| A second loan from A under the same cap | $10 | The draw paid zero | [open](https://testnet.bscscan.com/tx/0xe4fc3387d496bc69f82ce643bc508b470a36c2c1d34e47c23634005ea40e4c50), [draw](https://testnet.bscscan.com/tx/0x71790c36ce28107ee68ace3a386e3f0cbdba0d13b8b33c4e60bc1b0825f0aaff) |
| Borrower repays $3 to B, then checks A's loan | $7 | One bit: covered. Back to Active | [repay](https://testnet.bscscan.com/tx/0x0df6a61f4c0617dd1c522dbe97ace6c23f630c769926a5d490e29ee447261255), [check](https://testnet.bscscan.com/tx/0xc6e8d5ff2888194aff2945e7837c3ff0c7416f05363fe9767ffed9b2caacc691), [publish](https://testnet.bscscan.com/tx/0xc101dcbf0dd783a1b275659e60183f5720e5011e357bc6f1a9c63354f155296c), [settle](https://testnet.bscscan.com/tx/0x8a0b2e8ce3969473389581d95047cd761df08df14b93d92437d86c4dfd91c464) |

The script decrypts the total as the borrower at each step, confirms that neither lender's wallet can decrypt it, then repays and closes all three agreements and checks that the total is back to zero.

**Agreement #6, the keeper.** A loan of $10 against 0.03 cWBNB on the demo feed with a 120 s cure window. Nobody presses a button after the draw: [`ops/keeper.mjs`](../ops/keeper.mjs) runs a sealed check, publishes when the price falls to $470, waits out the cure window, checks again, liquidates and settles. Log: [`deployments/e2e-keeper-bsc-testnet-2026-12-23-v6.log`](../deployments/e2e-keeper-bsc-testnet-2026-12-23-v6.log).

**Agreement #19, the same repaid loan on the current SDK.** Run on 2026-12-24 after `ops/` moved from the deprecated `@zama-fhe/relayer-sdk` to `@zama-fhe/sdk` 3.9: $5 and a $0.05 fee against 0.03 cWBNB on Chainlink, a sealed check that stays sealed, repayment of $5.05 and a close that returns the collateral. It has the auditor from its terms, not the demo auditor. Log: [`deployments/e2e-bsc-testnet-2026-12-24-sdk.log`](../deployments/e2e-bsc-testnet-2026-12-24-sdk.log).

After the runs the lender proposed and the borrower accepted a public demo auditor on agreements #1 to #6, so anyone can decrypt the terms in the app without a wallet. Its key is in [`deployments/bsc-testnet.json`](../deployments/bsc-testnet.json).

Earlier versions of the escrow, with their own runs and logs in [`deployments/`](../deployments), are listed in the same file. The one before this, `0x78Cc260a0376A983c69BA6Eb30208c226ad7f699`, ran the same six scenarios on 20 December; it was replaced on 23 December after a review found that a single dip under the liquidation line left the lender a standing right to seize.

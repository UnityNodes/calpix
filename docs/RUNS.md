# Live runs on BSC testnet

Every address, agreement and transaction behind the claims in the [README](../README.md).

| Contract | Address |
|---|---|
| CalpixEscrow | [`0x78Cc260a0376A983c69BA6Eb30208c226ad7f699`](https://testnet.bscscan.com/address/0x78Cc260a0376A983c69BA6Eb30208c226ad7f699) |
| ConfidentialWBNB (cWBNB, ERC-7984 wrapper over WBNB) | [`0x3E20Aa224A3d17317B5D81f669CA7387D2fb4730`](https://testnet.bscscan.com/address/0x3E20Aa224A3d17317B5D81f669CA7387D2fb4730) |
| Zama cUSDCMock, the debt token | [`0xbD875FBC6048461f703691793049Da082CeF9e78`](https://testnet.bscscan.com/address/0xbD875FBC6048461f703691793049Da082CeF9e78) |
| Chainlink BNB/USD | [`0x2514895c72f50D8bd4B4F9b1110F0D6bD2c97526`](https://testnet.bscscan.com/address/0x2514895c72f50D8bd4B4F9b1110F0D6bD2c97526) |
| DemoFeeds, gives each user a price feed they own, for the demo | [`0x1a162E281d63c00e1dD6E96EF7B0Bd860680c55B`](https://testnet.bscscan.com/address/0x1a162E281d63c00e1dD6E96EF7B0Bd860680c55B) |

The source of both contracts is verified on Sourcify: [CalpixEscrow](https://repo.sourcify.dev/97/0x78Cc260a0376A983c69BA6Eb30208c226ad7f699), [DemoFeeds](https://repo.sourcify.dev/97/0x1a162E281d63c00e1dD6E96EF7B0Bd860680c55B).

The agreements below ran through the real Zama relayer and KMS on 2026-12-20. Full logs: [`deployments/e2e-bsc-testnet-2026-12-20-v5.log`](../deployments/e2e-bsc-testnet-2026-12-20-v5.log), [`deployments/e2e-liquidation-bsc-testnet-2026-12-20-v5.log`](../deployments/e2e-liquidation-bsc-testnet-2026-12-20-v5.log), [`deployments/e2e-covenant-bsc-testnet-2026-12-20-v5.log`](../deployments/e2e-covenant-bsc-testnet-2026-12-20-v5.log). Earlier addresses of the contract are in [`deployments/bsc-testnet.json`](../deployments/bsc-testnet.json); their runs are the older logs in [`deployments/`](../deployments).

**Agreement #1, repaid and closed.** $5 and a $0.05 fee against 0.03 cWBNB on Chainlink. A routine check stays sealed and the status stays Active; the borrower repays $5.05; close returns the collateral.
[open](https://testnet.bscscan.com/tx/0x94cb44b2f972ad57c618d88ace9bd521cb894b67b514ba412744c57c64061011) ·
[accept](https://testnet.bscscan.com/tx/0xab2e87a561b1e2bcd0a81835d760605577265755255ca5a9c1e17b65ba20b263) ·
[collateral](https://testnet.bscscan.com/tx/0xae39116488c78e6b7984bf66b22fc6d3996c17930e13491acb2c95fb82e16129) ·
[draw](https://testnet.bscscan.com/tx/0x410e0066f757ed12c09ea7e986ce90d8b5585ed0400197bd0c7b840fbeab0eb9) ·
[private check](https://testnet.bscscan.com/tx/0xb5954954c3b25ef497eddf7d92411cdb070f8935f7510d18761855224224ff2f) ·
[repay](https://testnet.bscscan.com/tx/0x227f73a9d4201d0a895d18c75d78a16db889654c8032476c7204f255301542d9) ·
[close](https://testnet.bscscan.com/tx/0x4082128c8bac7f6000a163fb82e09af8b832546661c498e3c6f86ada5bbc6ae2) ·
[settle](https://testnet.bscscan.com/tx/0x3f30037fb05b4055f9728a96043729655f65dc3ff5175bd9c3191c28b1272d31)

**Agreement #2, a dodge that fails, margin call, cure, liquidation.** $10 and a $0.10 fee against 0.03 cWBNB at $600 with a 120-second cure window, on a demo feed. Ratios are collateral value over the debt of $10.10.

| Step | Price | Ratio (parties only) | Public bit | Transactions |
|---|---|---|---|---|
| Draw, routine check | $600 | 178.2% | none | [draw](https://testnet.bscscan.com/tx/0xd0258cd58fc6373f8159269c0772e34137c526b1e0fce2ae1d788d983bd4c3bd), [private check](https://testnet.bscscan.com/tx/0x500cd861da64efe46fd364ac54b5c786a867d8cd2827d4c49e7ad5ac48665c88) |
| Borrower posts zero twice to erase the check; margin call lands anyway | $500 | 148.5% | short | [check](https://testnet.bscscan.com/tx/0x5ff8f105b0a0fdeea63d05e8395dcd56b74cec479477ace255efdf62df05d36c), [zero top-up](https://testnet.bscscan.com/tx/0xf3a03f193acebe800964064a10683854276d6cfd1e5574ed2112c41a7a4f26dd), [publish](https://testnet.bscscan.com/tx/0x4e9e8e5e3b45163fde0b6451b768ec2b62aa42d991c5d9bf071d8ea8ffd62b72), [zero top-up](https://testnet.bscscan.com/tx/0xe99a1a6b8bff5035ded2e603ec64e75c6ea9403c4a2c0627f1e4f6b933d724e6), [settle](https://testnet.bscscan.com/tx/0x348e7240867e17135aad4017a5188daf7ebc1eb32b1af76a02d2236785d12c6f) |
| Top-up, cure | $500 | 158.4% | covered | [top-up](https://testnet.bscscan.com/tx/0xf815f5860aad8656387fe1830c4141834b7e9509e226022ebfe2157bd41efcf3), [check](https://testnet.bscscan.com/tx/0x70156deb76d694975ef960a05eee97fd4c2431da773091209e4bfc283b8217f1), [publish](https://testnet.bscscan.com/tx/0x00c5af6185186d648f43ca0cc02039d7f1f90c16025ee59a7d0e117e142b1cb6), [settle](https://testnet.bscscan.com/tx/0xa849649509874c193f982ecb50d374da8b158bb6f3dc34b0a6fde2580164f7dd) |
| Second call | $470 | 148.9% | short | [check](https://testnet.bscscan.com/tx/0xcbf6ba1c24c908fc69956859cfe69de193fa9e410a37bb391a281a27692ea119), [publish](https://testnet.bscscan.com/tx/0x5ef439c48f870e5aa72c43f95f6589b51de604db2a0c4039864acf9c499ffcaf), [settle](https://testnet.bscscan.com/tx/0x26031de8b8217543cc24446a5d5694154da43300258ce5cb65a476a48fd9088d) |
| Window closed | $470 | 148.9% | short | [check](https://testnet.bscscan.com/tx/0x4bd01e274a3bed2ac9c406a85305bda5d61f530298b955829a5af3ecb1aa43ff), [publish](https://testnet.bscscan.com/tx/0x8c617e9b099dd50d9551780121c3b70a300ff8332e3f057eb5a7ee1a45d6f396), [settle](https://testnet.bscscan.com/tx/0xc05e0b5bfa06db7652286edbc5ca4c04a4ee960b85f21cf35eb9751fa094f144) |
| Liquidation | $470 | 148.9% | short | [liquidate](https://testnet.bscscan.com/tx/0x20cc53b1a685a4930f28ba58d718ed3da851c053ad0af1e21555a9a3432caa78), [settle](https://testnet.bscscan.com/tx/0xe8c139dc13535f5ad754b9dc141e109f66f8237741c839e450cbf1a5dc0397fe) |

The lender received exactly 0.022563 cWBNB (10.10 × 1.05 / 470) and the borrower got the remaining 0.009437 back; the script checks both balances by decrypting them.

**Agreements #3, #4 and #5, two lenders and a cap on total borrowing.** Lender A and lender B are different wallets (B is the wallet that plays the auditor in the other runs). #3 and #4 are $5 against 0.02 cWBNB at $600, covered at 240% throughout; #5 is a $1 loan against 0.005 cWBNB that the cap refuses, so it pays nothing. The price never moves. The second column is what only the borrower can decrypt.

| Step | Borrower's total | What lender A learns | Transactions |
|---|---|---|---|
| Lender A lends $5 with a cap of $8 on total borrowing | $5 | Routine check: covered, nothing published | [open](https://testnet.bscscan.com/tx/0x1864b065c229698bf47e3809d1edbd2cdeab90e5b1150bf3d6bccac98468e5ee), [draw](https://testnet.bscscan.com/tx/0x3406dd8721f5c57cf572745eb7c7923f66b764bffad4fcde3aebceac7ee5a34f), [private check](https://testnet.bscscan.com/tx/0xf73f133bacce2a2777618665534152ad627c146b6dfb19f1b24b12ae5edd835e) |
| Lender B lends $5, no cap | $10 | Nothing | [open](https://testnet.bscscan.com/tx/0xdc1e02566e5470fcc40f904f6300161e046895931debf23a14753ca0cab7409e), [draw](https://testnet.bscscan.com/tx/0xc980c57781a82744865f8a85a3f72a6071cd7bdd48057615c554b776d5a4236d) |
| A checks again | $10 | One bit: short. Margin call, although A's collateral is at 240% | [check](https://testnet.bscscan.com/tx/0xfc73e0691251aacad7c787c975d67db0ca1df5f5b274dfe4a6e820620bbe1d9b), [publish](https://testnet.bscscan.com/tx/0x505334b3a4074a3809f986613c9ca5d0f131f641f996e3903f77f7e2a0d8c72c), [settle](https://testnet.bscscan.com/tx/0x4de06fea1deb2c98828b03b6451454dec02afc5e3272d2cb99465f8770253ff9) |
| A second loan from A under the same cap | $10 | The draw paid zero | [open](https://testnet.bscscan.com/tx/0xcb4674a30a1faf284869c2dda25bb43ac41b465030ca1f04caeef9824264cb80), [draw](https://testnet.bscscan.com/tx/0x8b4a0a8dadc1d5a7236b06877e04ddb18090ec35e6d676003a5328f93bb70d26) |
| Borrower repays $3 to B, then checks A's loan | $7 | One bit: covered. Back to Active | [repay](https://testnet.bscscan.com/tx/0x10d1da10fba9874ed8bc12c4af5cfea313fadc6cf93c6ed1106c3eb260946570), [check](https://testnet.bscscan.com/tx/0x41079052f85d0ee938f08cb153ff517068bf6056c5c54372b42847e255f0bfb1), [publish](https://testnet.bscscan.com/tx/0xd016c8c7008f0ef5fdff2f8c02530b4f4dfa6ab6fc2f64d54f052a680cc5bfe6), [settle](https://testnet.bscscan.com/tx/0x372eff007c67aee7982d7b795c0c357ae5b1b6cbbe1ea672fda5ffa72ade01bb) |

The script decrypts the total as the borrower at each step, confirms that neither lender's wallet can decrypt it, then repays and closes all three agreements and checks that the total is back to zero.

**Agreements #6 and #10, the keeper.** A loan of $10 against 0.03 cWBNB on the demo feed with a 120 s cure window. Nobody presses a button after the draw: [`ops/keeper.mjs`](../ops/keeper.mjs) runs a sealed check, publishes when the price falls to $470, waits out the cure window, checks again, liquidates and settles. Logs: [20 December](../deployments/e2e-keeper-bsc-testnet-2026-12-20-v5.log) for #6, [23 December](../deployments/e2e-keeper-bsc-testnet-2026-12-23-v5.log) for #10, the latter with the keeper that keeps two checks an hour in reserve for enforcement. Agreement #9 is an empty one: the test borrower had run out of collateral, so the pledge and the draw moved nothing, the borrower closed it, and the script now stops when a draw pays zero.

On 20 and 23 December the lender proposed and the borrower accepted a public demo auditor on every agreement except #9, so anyone can decrypt the terms in the app without a wallet. Its key is in [`deployments/bsc-testnet.json`](../deployments/bsc-testnet.json).

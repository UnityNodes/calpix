# Live runs on BSC testnet

Every address, agreement and transaction behind the claims in the [README](../README.md).

| Contract | Address |
|---|---|
| CalpixEscrow | [`0x67522163A92c5b3855c5a4d18ceBA4C69a9eF6f6`](https://testnet.bscscan.com/address/0x67522163A92c5b3855c5a4d18ceBA4C69a9eF6f6) |
| ConfidentialWBNB (cWBNB, ERC-7984 wrapper over WBNB) | [`0x3E20Aa224A3d17317B5D81f669CA7387D2fb4730`](https://testnet.bscscan.com/address/0x3E20Aa224A3d17317B5D81f669CA7387D2fb4730) |
| Zama cUSDCMock, the debt token | [`0xbD875FBC6048461f703691793049Da082CeF9e78`](https://testnet.bscscan.com/address/0xbD875FBC6048461f703691793049Da082CeF9e78) |
| Chainlink BNB/USD | [`0x2514895c72f50D8bd4B4F9b1110F0D6bD2c97526`](https://testnet.bscscan.com/address/0x2514895c72f50D8bd4B4F9b1110F0D6bD2c97526) |
| DemoFeeds, gives each user a price feed they own, for the demo | [`0x1a162E281d63c00e1dD6E96EF7B0Bd860680c55B`](https://testnet.bscscan.com/address/0x1a162E281d63c00e1dD6E96EF7B0Bd860680c55B) |

The source of both contracts is verified on Sourcify: [CalpixEscrow](https://repo.sourcify.dev/97/0x67522163A92c5b3855c5a4d18ceBA4C69a9eF6f6), [DemoFeeds](https://repo.sourcify.dev/97/0x1a162E281d63c00e1dD6E96EF7B0Bd860680c55B).

The agreements below ran through the real Zama relayer and KMS on 2026-12-27. Full logs: [`deployments/e2e-bsc-testnet-2026-12-27-v7.log`](../deployments/e2e-bsc-testnet-2026-12-27-v7.log), [`deployments/e2e-liquidation-bsc-testnet-2026-12-27-v7.log`](../deployments/e2e-liquidation-bsc-testnet-2026-12-27-v7.log), [`deployments/e2e-covenant-bsc-testnet-2026-12-27-v7.log`](../deployments/e2e-covenant-bsc-testnet-2026-12-27-v7.log). Earlier addresses of the contract are in [`deployments/bsc-testnet.json`](../deployments/bsc-testnet.json); their runs are the older logs in [`deployments/`](../deployments).

**Agreement #1, repaid and closed.** $5 and a $0.05 fee against 0.03 cWBNB on Chainlink. A routine check stays sealed and the status stays Active; the borrower repays $5.05; close returns the collateral.
[open](https://testnet.bscscan.com/tx/0x0645423607a4901fa662f67c4d003ffb811cb802d6d8161ba392a8b7885fc3d8) ·
[accept](https://testnet.bscscan.com/tx/0xc06bdd848bc58f8edfd2aae812f998593c8bebabd4dcec4f0cb9c49133e13932) ·
[collateral](https://testnet.bscscan.com/tx/0x9e6006d73d72c48231b7d2010e0e01ba95cf6cde3a3f861c564b1d6eed288152) ·
[draw](https://testnet.bscscan.com/tx/0x8b6fb50b6929fe298ea8b6429570461ad263684a344f2bcff7fad28cc437d010) ·
[private check](https://testnet.bscscan.com/tx/0xf1295aef4dce88bd952d325b405bfa2c5bfb0619c24f2a1c75a9c0403b304ada) ·
[repay](https://testnet.bscscan.com/tx/0x465424ac15c0dbbe3dd982222b5ac9b9c470ca0d1a35f48172ddab7697b881ed) ·
[close](https://testnet.bscscan.com/tx/0xfe919d7f2e06304a3c126ee1a6176fd5a0f4025fbd249b4763d7b098514f8153) ·
[settle](https://testnet.bscscan.com/tx/0x75dce394882b55ff890e4eafbb1c7ee498730aed488e25e6d1f01052befb9761)

**Agreement #2, a dodge that fails, margin call, cure, liquidation.** $10 and a $0.10 fee against 0.03 cWBNB at $600 with a 120-second cure window, on a demo feed. Ratios are collateral value over the debt of $10.10.

| Step | Price | Ratio (parties only) | Public bit | Transactions |
|---|---|---|---|---|
| Draw, routine check | $600 | 178.2% | none | [draw](https://testnet.bscscan.com/tx/0xb5f4f94be74282a1d922f89345acd5172e46c4c642caf1f9be2678b190336218), [private check](https://testnet.bscscan.com/tx/0x6998f4d1b251d33edd3d1c24aea3d6bc65600f94624c7532fe7e8df3d0e3833a) |
| Borrower posts zero twice to erase the check; margin call lands anyway | $500 | 148.5% | short | [check](https://testnet.bscscan.com/tx/0x404f7f6131817e5e2f7e48ce470af1f5175bf05d28dd520615196f28847cdb3d), [zero top-up](https://testnet.bscscan.com/tx/0xfc9cd3d1ceedb4efd700eef95aff5d05116d882fe464f26a418dcb089f4965eb), [publish](https://testnet.bscscan.com/tx/0x1d6771bca04f7263e1fc99a830759354f0d68e8dead65868c2fc85c490a4807a), [zero top-up](https://testnet.bscscan.com/tx/0x508dd2c404e255005ab044bd160248642df6e13d380d67b2c4035bfaa346de18), [settle](https://testnet.bscscan.com/tx/0x4e092d7189cf6312d40a749a9a9b1f65dfc5e982e69fc4dea2de074364f89c1e) |
| Top-up, cure | $500 | 158.4% | covered | [top-up](https://testnet.bscscan.com/tx/0xbf1abbed78792e6fa0e8a8fa9608e06b8efea561435721e78ecc17ff32c3fa1f), [check](https://testnet.bscscan.com/tx/0xdab83026646fc4c69c51a60ed71eb41691ef9d9c6cf6292ed44bbe69213e1219), [publish](https://testnet.bscscan.com/tx/0x7efa6b5bd8a1ac410a180b544ad6017b10d7fc13663fad047f3240a72949f63f), [settle](https://testnet.bscscan.com/tx/0x8067aa56c339b003d0e6071f00ba68d386111d1e6db27842f15f598682c177e1) |
| Second call | $470 | 148.9% | short | [check](https://testnet.bscscan.com/tx/0x1e93cafd9c50772e9ef5694554b7f1f1d18a502bd5d4c4e60e15985a4a0bd794), [publish](https://testnet.bscscan.com/tx/0x06853f14da13b001de34068fc0de0f1f5184777280a08aa39f53bdf2c0f0c03f), [settle](https://testnet.bscscan.com/tx/0xaaee22aa24a26342d7e86426a4e22c7ec0a7ce074171631b0f890cac4fa13cfb) |
| Window closed | $470 | 148.9% | short | [check](https://testnet.bscscan.com/tx/0xff0be46c57d2d81f8071680d316c3b5564ed3598d13730ec68527a3bdf3a3a5c), [publish](https://testnet.bscscan.com/tx/0x4aaa49b4681ee430cc2eee2c7a562e6f519a762aa00176981ae0e98a3d4b6f03), [settle](https://testnet.bscscan.com/tx/0x511671268a1cd0a941b097a4176a6aa2acf9c5407f55bb8da5572cf8e2250510) |
| Liquidation | $470 | 148.9% | short | [liquidate](https://testnet.bscscan.com/tx/0x164c62ba2c6e6842430244bc84e1f138928144f5e6c1a9bce0c7243fb8605098), [settle](https://testnet.bscscan.com/tx/0x1e27cd6bdad6fb46ed6c5dab832c969bd518e593cd3e5de2dd0b7c960875cad5) |

The lender received exactly 0.022563 cWBNB (10.10 × 1.05 / 470) and the borrower got the remaining 0.009437 back; the script checks both balances by decrypting them.

**Agreements #3, #4 and #5, two lenders and a cap on total borrowing.** Lender A and lender B are different wallets (B is the wallet that plays the auditor in the other runs). #3 and #4 are $5 against 0.02 cWBNB at $600, covered at 240% throughout; #5 is a $1 loan against 0.005 cWBNB that the cap refuses, so it pays nothing. The price never moves. The second column is what only the borrower can decrypt.

| Step | Borrower's total | What lender A learns | Transactions |
|---|---|---|---|
| Lender A lends $5 with a cap of $8 on total borrowing | $5 | Routine check: covered, nothing published | [open](https://testnet.bscscan.com/tx/0x78798d5a53410771e8b389b9526f324476b62f8485f117b104d8d0fecf0c8037), [draw](https://testnet.bscscan.com/tx/0x934c2cb5ec1be25410594ab4d6144e058e61f069de85005522654a1ff0daf3db), [private check](https://testnet.bscscan.com/tx/0xf4bb4bc0d8d112ad261951ddf237f28dfe1dcf9bf5ca01a9c2e67cbae9a055c8) |
| Lender B lends $5, no cap | $10 | Nothing | [open](https://testnet.bscscan.com/tx/0x763a65a072720fed69e6cc86b03ba6e246245bcc0279b59057b7e771a8bd77a9), [draw](https://testnet.bscscan.com/tx/0x96bca5e55df33ab4cb7574cad70896238b925171d1551167e5c764b740453b69) |
| A checks again | $10 | One bit: short. Margin call, although A's collateral is at 240% | [check](https://testnet.bscscan.com/tx/0x13ac18918e0515835d272116540af1d193a30d5b51e95873eeffdabacd9d8de8), [publish](https://testnet.bscscan.com/tx/0x4f73a3187da7da4baaaddab8a681a2e5ec8a7a0754e2387a93bcad0c0c05f760), [settle](https://testnet.bscscan.com/tx/0x7ea4494aa957b2f490757fd5e2aadcd3ef7c81eaec228be60f13e276e2dc7024) |
| A second loan from A under the same cap | $10 | The draw paid zero | [open](https://testnet.bscscan.com/tx/0x539393bcc4899c07203404a6c269962c9604ce252ed999b809b44bd81ffa3197), [draw](https://testnet.bscscan.com/tx/0x15f9c52b42a0f8d01d7c9126678cb7de7cc9c32609e2e9790e22e9f8d62aea86) |
| Borrower repays $3 to B, then checks A's loan | $7 | One bit: covered. Back to Active | [repay](https://testnet.bscscan.com/tx/0x83ae3ccb5005141745314448eb3b679e7c305e70c9b5c6ccd3e92145732d1f4b), [check](https://testnet.bscscan.com/tx/0xe071085675a860a025215b16d69ebf3d7057ef155c062b295739aaac912f2e7c), [publish](https://testnet.bscscan.com/tx/0xd3ad5182b0b57595b9165510a4bca3562f22c8b6dbc27061dbfa301e9e72361b), [settle](https://testnet.bscscan.com/tx/0x06a762c265852b408061a26422b0467b9a1acde5a9ae1cd0abf8e68ef08c7348) |

The script decrypts the total as the borrower at each step, confirms that neither lender's wallet can decrypt it, then repays and closes all three agreements and checks that the total is back to zero.

**Agreement #6, the keeper.** A loan of $10 against 0.03 cWBNB on the demo feed with a 120 s cure window. Nobody presses a button after the draw: [`ops/keeper.mjs`](../ops/keeper.mjs) runs a sealed check, publishes when the price falls to $470, waits out the cure window, checks again, liquidates and settles. Log: [`deployments/e2e-keeper-bsc-testnet-2026-12-27-v7.log`](../deployments/e2e-keeper-bsc-testnet-2026-12-27-v7.log).

After the runs the lender proposed and the borrower accepted a public demo auditor on agreements #1 to #6, so anyone can decrypt the terms in the app without a wallet. Its key is in [`deployments/bsc-testnet.json`](../deployments/bsc-testnet.json).

Earlier versions of the escrow, with their own runs and logs in [`deployments/`](../deployments), are listed in the same file. The one before this, `0x67522163A92c5b3855c5a4d18ceBA4C69a9eF6f6`, ran the same six scenarios on 23 December. It was replaced on 27 December after an internal audit found that a hostile token could reveal another loan's numbers and that one party could block the other's checks (PRIVACY.md, threats 3a and 15).

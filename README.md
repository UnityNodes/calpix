# Calpix

Confidential collateral escrow for bilateral loans on BNB Chain, built on the Zama Protocol (FHE).

A lender and a borrower open one agreement. Principal, collateral, debt and the three ratio lines are encrypted end to end. The contract enforces the opening ratio, opens a margin call with a cure window, and liquidates only what covers the debt plus the penalty, all on ciphertexts. The chain learns one bit, and only when the status has to move.

- App: https://calpix.unitynodes.com
- Contract on BSC testnet: [`0xef6d39940286D04d84E46363e900695BbFC2C4b3`](https://testnet.bscscan.com/address/0xef6d39940286D04d84E46363e900695BbFC2C4b3)
- Privacy model and threats: [PRIVACY.md](./PRIVACY.md)

## Who it is for

Desks that lend to each other against crypto collateral: market makers, funds, credit desks. Today they pick one of two bad options.

- Keep the collateral with a custodian and check the ratio by hand. The rule depends on people and on trust in the custodian.
- Put the loan on a public chain. Then every amount, every ratio and the exact liquidation price are visible, and a large position becomes a target.

Calpix keeps the second option's guarantees (the contract holds the collateral and enforces the rule) without its exposure. Only the parties, and an auditor the borrower accepts, can read the numbers.

## How one agreement runs

| Step | Who | What happens on chain |
|---|---|---|
| Open | lender | Terms are encrypted in the browser: principal, opening ratio, call line, liquidation line. The contract clamps them so that call ≤ open and liquidation ≤ call. |
| Accept, pledge | borrower | Accepts the terms and posts collateral as a confidential ERC-7984 transfer. |
| Draw | borrower | The contract compares collateral × price with principal × opening ratio on ciphertexts and pays the principal, or zero if short. Outsiders cannot tell which. |
| Check | any party | The contract computes "below the line?" as an encrypted bit that only the parties can read. If nothing needs to change, it stays sealed and expires in 15 minutes. |
| Publish, settle | lender or borrower | When the bit must move the status, a party publishes it. Zama's KMS decrypts it, the signed result is checked on chain, and the status changes: margin call, cure, or liquidatable after the window. |
| Liquidate | lender | Seizes min(collateral, debt × (1 + penalty) / price) and returns the rest to the borrower, both as encrypted transfers. |
| Repay, close | borrower | Repays any amount; once the encrypted debt is zero, the collateral comes back. |

Any change to collateral or debt cancels a pending check, so a top-up is never overtaken by a stale result. A published result expires after an hour and cannot be replayed.

## What is encrypted and who can decrypt it

| Value | Type | Lender | Borrower | Auditor | Everyone else |
|---|---|---|---|---|---|
| Principal | `euint64` | yes | yes | yes | no |
| Collateral held | `euint64` | yes | yes | yes | no |
| Debt outstanding | `euint64` | yes | yes | yes | no |
| Opening, call and liquidation ratios | `euint64` | yes | yes | yes | no |
| Seized and refunded amounts | `euint64` | yes | yes | yes | no |
| Result of a routine check | `ebool` | yes | yes | yes | no |
| A result a party publishes to move the status | `ebool`, then public | yes | yes | yes | yes |

Decryption rights are set with `FHE.allow` on every new value. The auditor is proposed by the lender, accepted by the borrower, has an expiry, and can be removed by either party; a removed or expired auditor gets no access to values created after that. Nobody else, including the deployer, has a decryption path.

Public by design: the two addresses, the tokens, the price feed, the cure window, the penalty, the status, the cure deadline, and the fact that a transaction happened.

## Why checks are sealed

If every check published its bit, anyone could line up the bits against the public price and find the liquidation price. The test `test_probe_publishedBitsBracketTheCallPrice` does exactly that: 31 published checks between $700 and $400 pin the call price to within $10. With sealed checks, `test_probe_sealedBitsLeaveTheCallPriceUnknown` runs the same 31 checks and learns nothing, and `test_sealedCheck_publicTranscriptIsTheSameWhetherCoveredOrShort` shows that the events of a sealed check look the same whether the loan is covered or short.

What still leaks is the moment the status moves: when a margin call opens, the world learns the loan crossed its call line at that price. That is the one bit the contract needs to enforce anything. The details are in [PRIVACY.md](./PRIVACY.md).

## Live on BSC testnet

| Contract | Address |
|---|---|
| CalpixEscrow | [`0xef6d39940286D04d84E46363e900695BbFC2C4b3`](https://testnet.bscscan.com/address/0xef6d39940286D04d84E46363e900695BbFC2C4b3) |
| ConfidentialWBNB (cWBNB, ERC-7984 wrapper over WBNB) | [`0x3E20Aa224A3d17317B5D81f669CA7387D2fb4730`](https://testnet.bscscan.com/address/0x3E20Aa224A3d17317B5D81f669CA7387D2fb4730) |
| Zama cUSDCMock, the debt token | [`0xbD875FBC6048461f703691793049Da082CeF9e78`](https://testnet.bscscan.com/address/0xbD875FBC6048461f703691793049Da082CeF9e78) |
| Chainlink BNB/USD | [`0x2514895c72f50D8bd4B4F9b1110F0D6bD2c97526`](https://testnet.bscscan.com/address/0x2514895c72f50D8bd4B4F9b1110F0D6bD2c97526) |
| DemoPriceFeed, owner-set price for the demo | [`0x3DF86aBE4017d3887b7FFb3605FBfC0Ab3Aa73ae`](https://testnet.bscscan.com/address/0x3DF86aBE4017d3887b7FFb3605FBfC0Ab3Aa73ae) |

Both agreements below ran through the real Zama relayer and KMS on 2026-12-18. Full logs: [`deployments/e2e-bsc-testnet-2026-12-18-sealed.log`](./deployments/e2e-bsc-testnet-2026-12-18-sealed.log), [`deployments/e2e-liquidation-bsc-testnet-2026-12-18-sealed.log`](./deployments/e2e-liquidation-bsc-testnet-2026-12-18-sealed.log).

**Agreement #1, repaid and closed.** $10 against 0.05 cWBNB. A routine check stays sealed and the status stays Active; repay; close returns the collateral.
[open](https://testnet.bscscan.com/tx/0x3dae0c19771de7945209da2a92f303f7f3d7f545d01231bc6fa353cbaacfac61) ·
[pledge](https://testnet.bscscan.com/tx/0xd4420f36c4c7bb494f1a30ab1c13a3f0dd38164b3ecce82c4181db9d1ff107ac) ·
[draw](https://testnet.bscscan.com/tx/0x73cc4a07ad820b09755393bc65f802cb6365b21a26bcaaf7cf75df418d242c7b) ·
[sealed check](https://testnet.bscscan.com/tx/0x4af0817a69dfdf2171185d0dea5ff8cdd5e6ac8b49e4ccac152af8ec956b1e21) ·
[repay](https://testnet.bscscan.com/tx/0x7b57910867e51a0bfee022549c1b4dde4aea1899d28f3c213d293ede2f0ce4ef) ·
[close](https://testnet.bscscan.com/tx/0x2ba5b1facc0298c84e810f3b06d4f608abb1bed64a8424e28210be6fc205c4b4) ·
[settle](https://testnet.bscscan.com/tx/0x5226180a55c29865be6c5409fe2b85f21ec122f68c323360d9403abbb0cf0cde)

**Agreement #2, margin call, cure, liquidation.** $10 against 0.03 cWBNB at $600 with a 120-second cure window, on the demo feed.

| Step | Price | Ratio (parties only) | Public bit | Transactions |
|---|---|---|---|---|
| Draw, routine check | $600 | 180% | none | [draw](https://testnet.bscscan.com/tx/0xf1d31801e86959b5d0609e723a66330ce045b5bbf60789c187b51153dc682c07), [sealed check](https://testnet.bscscan.com/tx/0xb99c1fc7526da0d84a6517c7350a65243360497eb64fce3b060986f8e3f99e35) |
| Margin call | $500 | 150% | short | [check](https://testnet.bscscan.com/tx/0x7a4829296fda1f2b75e9114dc0f817576fd2d00640a4184e0ff2ee1cc0b5ac8c), [publish](https://testnet.bscscan.com/tx/0xa386d012d2a3f6cbc1e1f511bf6fcd509d8ae0dca91cb65c1c1c73b79030b575), [settle](https://testnet.bscscan.com/tx/0x952c6ab55a9cae359e881e876f0d15e7953654cac561f7eb1142fb2d73ee7764) |
| Top-up, cure | $500 | 160% | covered | [top-up](https://testnet.bscscan.com/tx/0x478830ab60cced796d3b9a1286e97ee3be704f531085938482df325bc6ddf4be), [publish](https://testnet.bscscan.com/tx/0x9ae7266ced642063af81c5c57485cb0b2297fca804b80b6b1be849958c304af1), [settle](https://testnet.bscscan.com/tx/0x0b558aac0cf01021b7d241c560dbee12138737b16bd4233b83bf5f842b268d4f) |
| Second call | $470 | 150.4% | short | [publish](https://testnet.bscscan.com/tx/0x9a7ef358ad34ec532d675c3f3dbcbb0abadb7cb84a92381e8752dd9089de1f6b), [settle](https://testnet.bscscan.com/tx/0xb06c7a9346dbd5e1a050ca32618da1cd1e9cfb5aefa5427e117d0772f0df1376) |
| Window closed | $470 | 150.4% | short | [publish](https://testnet.bscscan.com/tx/0xaf39f08a1994a53fe502a050ad683b6cabfa00854cef982d18dad6896b9c99f3), [settle](https://testnet.bscscan.com/tx/0x62c63e8ce3e65a08ea41f4deff648a913b689e1ee0419eae41abe595ebd2a9ae) |
| Liquidation | $470 | | short | [liquidate](https://testnet.bscscan.com/tx/0x916f363de204317b4cac0589bdc19e7d25246434af9e3f73d5e4eebafa7013c5), [settle](https://testnet.bscscan.com/tx/0xf736a253960af9d3ad84452263e841669ece5b835f9c35c317ce2d7530163c22) |

The lender received exactly 0.02234 cWBNB (10.5 / 470) and the borrower got the remaining 0.00966 back; the script checks both balances by decrypting them.

## Cost

Gas on BSC testnet, from the logs above:

| Call | Gas |
|---|---|
| open | 1.18 M |
| postCollateral | 0.76 M |
| draw | 0.66 M |
| repay | 0.75 M |
| requestCheck | 0.38 M |
| publish | 0.09 M |
| settle a call | 0.38 M |
| settle a close | 0.88 M |
| liquidate | 0.62 M |
| settle a liquidation | 1.23 M |

FHE cost per resulting value, measured with fhevm-forge `getHCU` in `test_hcu_perValueCosts`: debt after draw 2.85 M HCU, collateral after a withdrawal 2.83 M, a call or liquidation bit 2.59 M. The whole test suite runs with the HCU limits switched on.

Zama's relayer decrypted a published bit in 2.3 to 8.6 seconds; reading a sealed bit privately took 4.5 to 6.6 seconds.

## Run it

```bash
npm ci
forge soldeer install
forge test
```

51 tests. They run with `isolate = true`, so every call is its own transaction, as on chain.

End to end on BSC testnet (needs funded keys in `.env`: `DEPLOYER_PRIVATE_KEY`, `BORROWER_PRIVATE_KEY`, `AUDITOR_PRIVATE_KEY`):

```bash
node ops/e2e.mjs
node ops/e2e-liquidation.mjs
```

Web app:

```bash
cd web && npm ci && npm run dev
```

The app is Next.js with wagmi and viem; encryption, private reads and public reveals run in the browser through Zama's `@zama-fhe/sdk` (3.9, its `bscTestnet` preset). The ops scripts in `ops/` still use `@zama-fhe/relayer-sdk/node`. An agreement page is readable without a wallet; connect the lender's, borrower's or auditor's wallet to unseal the book and act.

## Path to mainnet

The same bytecode runs on BSC mainnet: `ZamaMultiChainConfig` selects Zama's BSC mainnet coprocessor for chain 56. What changes:

- Price: Chainlink BNB/USD on BSC mainnet, [`0x0567F2323251f0Aab15c8dFb1967E4e8A7D42aeE`](https://bscscan.com/address/0x0567F2323251f0Aab15c8dFb1967E4e8A7D42aeE). The demo feed exists only on testnet. The contract already refuses prices older than `maxPriceAge` and non-positive answers.
- Tokens: any ERC-7984 pair, for example an OpenZeppelin wrapper over WBNB for collateral and a confidential stablecoin for debt. Decimals must fit `euint64`.
- Keeper: today a party starts each check. Production needs a watcher run by the lender, or by both sides, that checks on every price move and publishes only when the bit is actionable.

Not done yet: an external audit, interest or fees on the loan, and a fallback when the oracle stalls during a cure window.

## Known limits

- The status change itself is public, and so is the time of every transaction.
- The opening check pays zero instead of reverting, so a failed draw is not visible on chain, but the borrower sees a zero balance change.
- `DemoPriceFeed` is owner-controlled and used only so that a margin call can be shown in minutes.

## Name

From the Nahuatl *calpixqui*, the steward who collected tribute and kept the record of who owed what. No relation to Aztec Network.

## License

BSD-3-Clause-Clear. See [LICENSE](./LICENSE).

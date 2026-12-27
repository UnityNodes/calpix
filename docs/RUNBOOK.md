# Calpix runbook

What to do when something around the escrow breaks. `CalpixEscrow` has no owner, no pause and no upgrade path, so every answer below is about what the parties and the keeper do; nobody can stop or change the contract.

## Before a mainnet deploy

```bash
forge build
cd ops && node preflight.mjs mainnet
```

The preflight reads [`deployments/bsc-mainnet.config.json`](../deployments/bsc-mainnet.config.json) and checks that Zama's ACL, coprocessor and KMS verifier have code on chain 56, that the Chainlink BNB/USD feed answers and is fresh, that both tokens have a valid wrapper in Zama's wrappers registry, that their decimals are within five places, and, once deployed, that the escrow's bytecode equals this repo's build. On 2026-12-20 it passes everything except the two wrappers and the escrow, which do not exist there yet: Zama has not yet published a wrappers registry for BSC mainnet; it says confidential tokens launch there in 2027. Deploy when the escrow itself is the only item the preflight still marks "not yet":

```bash
CONFIRM_MAINNET=true CALPIX_TOKENS=<collateral>,<debt> forge script script/DeployMainnet.s.sol --rpc-url https://bsc-dataseed.bnbchain.org --broadcast
```

The same preflight against testnet (`node preflight.mjs testnet`) passes, with one warning: the collateral wrapper there is this repo's `ConfidentialWBNB`, because Zama's testnet registry lists only `cUSDCMock`.

## The keeper

[`ops/keeper.mjs`](../ops/keeper.mjs) runs with the lender's key, checks each of the lender's agreements every fifteen minutes, keeping two of the six hourly checks for enforcement, publishes only when the status must move, liquidates after the cure window and settles answers left waiting. Units for systemd are in [`ops/systemd/`](../ops/systemd): the keeper restarts itself after a crash, writes a heartbeat after every round, and a timer runs [`ops/keeper-health.mjs`](../ops/keeper-health.mjs) every five minutes. Both send an alert to `ALERT_WEBHOOK_URL` (any endpoint that accepts `{"text": ...}`, such as a Slack or Discord webhook) when a round fails or the heartbeat is older than ten minutes. On this server the keeper has run for the testnet lender since 2026-12-20.

| Symptom | What it means | What to do |
|---|---|---|
| Alert "keeper looks down" | No round in ten minutes | `systemctl status calpix-keeper`, `journalctl -u calpix-keeper`. Funds are not at risk while it is down: the lender only acts later. Either party can check from the app meanwhile. |
| Alert with `CheckLimit` | Six checks spent on that agreement this hour | Nothing; the keeper tries again after the window. If it repeats, the keeper is checking too often: raise `--every`. |
| Alert with `StalePrice` | The feed is older than the agreement allows | See "The price feed stops" below. |
| Log line "the last seizure got no answer" | Zama did not decrypt within an hour | Nothing; the borrower has an hour to act, then the keeper tries again. |
| Alert with `RequestExpired` | A published answer was not settled within an hour | The next round requests a fresh check. |

## The live run

On `/app/live` the visitor's browser makes a lender and a borrower key, mints and wraps its own test tokens, encrypts and signs every step. The server holds no party key. [`ops/live.mjs`](../ops/live.mjs) is a faucet: it listens on localhost only, the app's `/api/live/grant` route passes requests on, and each request sends test BNB for gas to two addresses that have never been used (0.002 to the lender, 0.0054 to the borrower, which also covers its collateral). Three grants per hour per address and thirty per day. At the end of a run the browser sends unspent BNB back; a finished run costs the pool about 0.0045 BNB, most of it the collateral that stays wrapped.

| Symptom | What it means | What to do |
|---|---|---|
| Page says the demo cannot hand out test funds | The faucet is down or not answering | `systemctl status calpix-live`, `journalctl -u calpix-live`. The recorded runs keep working. |
| Page says the demo is out of test BNB | One of the two gas wallets holds under 0.008 BNB | Run `node live-setup.mjs` with the main `.env` loaded: it tops both up from the deployer to 0.15 BNB each (`LIVE_LENDER_GAS`, `LIVE_BORROWER_GAS` set other targets). Stop the keeper meanwhile. |
| Visitor is told their address started several runs | Three grants in the last hour from one address | Wait an hour. The count is in `/var/lib/calpix-live/state.grants.json`. |
| A step shows "Stopped" | An RPC or relayer call failed in the visitor's browser | The visitor presses the same button; finished parts are kept. "Start over with new wallets" always works. |

## The price feed stops

Every call that compares collateral with debt reads the feed and reverts with `StalePrice` once the answer is older than the agreement's `maxPriceAge` (at most one day): checks, draws, withdrawals and liquidation. The one exception is a call check after the due date, which is short without reading a price. Repaying, topping up and closing a repaid loan do not need a price and keep working.

So a stalled feed freezes enforcement in both directions. A loan in a margin call cannot be liquidated, and a borrower who tops up cannot prove the cure. When the feed comes back, the first check decides on the current price: covered returns the loan to Active, short after the deadline makes it Liquidatable. A borrower worried about a stall should top up early; the top-up counts as soon as the feed is fresh again.

There is no second oracle yet. That is listed under "Not done yet" in the README.

## Zama's relayer or KMS is down

Requesting a check and publishing it are on-chain calls and keep working. Settling needs the KMS signature, so the status cannot move. A published answer must be settled within an hour (`REQUEST_TTL`); after that, request a fresh check, which uses one more check from the hour's budget. Private reads by the parties also go through the relayer and wait for it.

A quieter failure is a backlog: transactions go through and the status page stays green, but new values reach Zama's gateway late and decryption answers "Ciphertext not ready for decryption on the gateway chain". It happened on BSC testnet on 24 December 2026 from about 09:35 UTC. Values that arrived before it kept decrypting. The site watches for this without sending a transaction: `/api/zama` takes up to six values that any app was allowed to read on BSC testnet in roughly the last fifteen minutes, skips the newest minute and a half, and asks the gateway whether they arrived. Half or fewer means `delayed`, and the live run then shows a notice that leads to agreement #2. It reads `unknown`, with no notice, when a source does not answer or there is too little traffic. `ZAMA_GATEWAY_RPC_URL` sets another gateway RPC.

## A party's key is compromised

| Whose key | What the attacker can do | What it cannot do |
|---|---|---|
| Lender | Read the lender's agreements; spend the lender's checks; open new agreements; liquidate a loan that is already Liquidatable | Redirect a payout: the contract pays only the lender address in the terms. But whoever holds the key controls that address and can move tokens on from it |
| Borrower | Read the borrower's agreements and total borrowing; repay; withdraw collateral above the opening line to the borrower address; ask to close | Withdraw below the opening line, or have the contract pay any address but the borrower's. Tokens that arrive there can be moved on with the same key |
| Auditor | Read what was shared until the mandate ends | Check, publish or move funds |

A leaked key cannot be rotated inside an existing agreement: empty the address, close the agreement and open a new one from a fresh address. Access already granted on the Zama ACL cannot be revoked (PRIVACY.md, threat 9).

## Zama upgrades its contracts

Zama's ACL, coprocessor and KMS verifier sit behind proxies. The escrow stores only their addresses, so an upgrade behind the same proxies needs nothing from Calpix. A move to new addresses would need a new escrow and a fresh `forge build` with the new `@fhevm/solidity` config; existing agreements would have to be closed on the old one.

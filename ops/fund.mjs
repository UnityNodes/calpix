import { borrower, ctoken, cwbnbAddr, encrypt, finish, GAS, lender, log, send } from "./lib.mjs";

const units = BigInt(process.argv[2] ?? "0");
if (units <= 0n) throw new Error("usage: node fund.mjs <cWBNB units to move from the lender to the borrower>");

const gift = await encrypt(lender, [units], cwbnbAddr);
await send("test cWBNB lender → borrower", ctoken(cwbnbAddr, lender).confidentialTransfer(borrower.address, gift.handles[0], gift.proof, GAS));
log(`moved ${units} units`);
finish();

import { parentPort } from "node:worker_threads";
import { NO_CAP, borrower, cusdcAddr, cwbnbAddr, encrypt, lender } from "../lib.mjs";
import { SEIZED, TERMS } from "./terms.mjs";

const sealers = {
  terms: () => encrypt(lender, [TERMS.principal, TERMS.fee, TERMS.initBps, TERMS.callBps, TERMS.liqBps, NO_CAP]),
  collateral: () => encrypt(borrower, [TERMS.collateral]),
  topUp: () => encrypt(borrower, [TERMS.topUp]),
  repay: () => encrypt(borrower, [TERMS.principal + TERMS.fee]),
  seizedBack: () => encrypt(lender, [SEIZED], cwbnbAddr),
  loanBack: () => encrypt(borrower, [TERMS.principal], cusdcAddr),
  feeBack: () => encrypt(lender, [TERMS.fee], cusdcAddr),
};

parentPort.on("message", async ({ seq, name }) => {
  try {
    if (!Object.hasOwn(sealers, name)) throw new Error(`unknown ciphertext ${name}`);
    parentPort.postMessage({ seq, value: await sealers[name]() });
  } catch (e) {
    parentPort.postMessage({ seq, error: String(e?.shortMessage ?? e?.message ?? e) });
  }
});

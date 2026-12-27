"use client";

import { BaseError, ContractFunctionRevertedError } from "viem";
import { isNotReady } from "./zama-pulse";
import { isNodeBusy } from "./rpc";

const NOT_READY = "Zama has not processed this encrypted value yet, so it cannot be decrypted. The value is safe on chain. Try again in a few minutes.";

const NODE_BUSY = "BSC testnet has too many transactions waiting right now and refused this one. Nothing was sent. Try again in a minute.";

const FRIENDLY: Record<string, string> = {
  InvalidParty: "One of the addresses is missing or repeats another party.",
  InvalidTerms: "These terms are out of range.",
  NotLender: "Only the lender can do this.",
  NotBorrower: "Only the borrower can do this.",
  NotParty: "Only the lender or the borrower can do this.",
  NotAccepted: "The borrower has not accepted the terms yet.",
  WrongStatus: "The agreement is not in a state that allows this.",
  CheckPending: "A check is already waiting to be settled.",
  CheckLimit:
    "You have used all your checks on this agreement for this hour. The limit keeps anyone from narrowing the hidden numbers by checking again and again.",
  NoPendingCheck: "There is no check to settle.",
  RequestExpired: "The check has expired. Request a new one.",
  AlreadyPublished: "This check is already published. Settle it.",
  NotPublished: "This check is not published yet. Publish it first.",
  Superseded: "A newer check has already been settled, so this answer no longer counts. Request a new check.",
  SeizureCooldown: "The last seizure got no answer in time. The borrower now has an hour to act before the next one.",
  PastDue: "The loan is past its due date. Repay it and close to get the collateral back.",
  UnlistedToken: "This escrow does not accept that token.",
  ForeignAmount: "The token returned an amount it has no right to use, so the escrow refused it.",
  TermsChanged: "The terms changed after you read them. Reload and read them again.",
  StalePrice: "The price feed is older than this agreement accepts.",
  InvalidPrice: "The price feed returned an unusable value.",
  UnknownAgreement: "No agreement with this number.",
  NotOwner: "Only the owner of the demo feed can move its price.",
};

export function explain(error: unknown) {
  if (error instanceof Error && isNotReady(error.message)) return NOT_READY;
  if (isNodeBusy(error)) return NODE_BUSY;
  if (error instanceof BaseError) {
    const revert = error.walk(
      (e) => e instanceof ContractFunctionRevertedError,
    );
    if (revert instanceof ContractFunctionRevertedError) {
      const name = revert.data?.errorName;
      if (name && FRIENDLY[name]) return FRIENDLY[name];
      if (name) return name;
    }
    if (error.shortMessage.toLowerCase().includes("user rejected"))
      return "You rejected the request in your wallet.";
    return error.shortMessage;
  }
  return error instanceof Error ? error.message : String(error);
}

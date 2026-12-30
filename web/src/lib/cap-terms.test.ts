import assert from "node:assert/strict";
import { test } from "node:test";
import { CAP_FLOW, CAP_TERMS, debtPerLoan, ratioBps, totalAfterBoth, totalAfterRepay, type CapStage } from "./cap-terms.ts";

const FAUCET_COLLATERAL_BUDGET = 3_400n;

test("one loan fits under the cap, two do not, and the repayment brings the total back under it", () => {
  assert.ok(debtPerLoan <= CAP_TERMS.cap);
  assert.ok(totalAfterBoth > CAP_TERMS.cap);
  assert.ok(totalAfterRepay <= CAP_TERMS.cap);
});

test("the margin call comes from the cap alone: each loan stays above its opening ratio", () => {
  assert.ok(ratioBps > CAP_TERMS.initBps);
  assert.ok(CAP_TERMS.initBps > CAP_TERMS.callBps && CAP_TERMS.callBps > CAP_TERMS.liqBps);
});

test("two pledges cost the faucet no more than the single loan run", () => {
  assert.ok(CAP_TERMS.collateral * 2n <= FAUCET_COLLATERAL_BUDGET);
});

test("every step starts where the one before it ended", () => {
  const order = Object.values(CAP_FLOW);
  order.reduce<CapStage | null>((stage, step) => {
    assert.deepEqual(step.from, [stage]);
    return step.to;
  }, null);
});

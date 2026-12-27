import assert from "node:assert/strict";
import { test } from "node:test";
import { LAB, PRICES, bracket, callPrice, crossingAt, shortAt } from "./leak.ts";

test("runs the same 31 prices as the Forge probe, $700 down to $400", () => {
  assert.equal(PRICES.length, 31);
  assert.equal(PRICES[0], 700);
  assert.equal(PRICES.at(-1), 400);
});

test("published bits bracket the call price between $500 and $510, as the Forge probe asserts", () => {
  assert.deepEqual(bracket(30, PRICES.length), { lo: 500, hi: 510 });
});

test("a loan exactly on the call line counts as covered, like FHE.ge in the escrow", () => {
  assert.equal(callPrice(30), 510);
  assert.equal(shortAt(30, 510), false);
  assert.equal(shortAt(30, 500), true);
});

test("no checks leave the call price unknown", () => {
  assert.deepEqual(bracket(30, 0), { lo: null, hi: null });
});

test("every collateral the page offers ends in a $10 bracket that holds the call price", () => {
  for (let c = LAB.collateral.min; c <= LAB.collateral.max; c++) {
    const { lo, hi } = bracket(c, PRICES.length);
    assert.ok(lo !== null && hi !== null);
    assert.equal(hi - lo, LAB.step);
    assert.ok(callPrice(c) > lo && callPrice(c) <= hi);
  }
});

test("before the crossing an outsider has a ceiling and no floor, as the Forge probe with an acting lender", () => {
  const crossing = crossingAt(30);
  assert.equal(PRICES[crossing], 500);
  assert.deepEqual(bracket(30, crossing), { lo: null, hi: 510 });
  assert.deepEqual(bracket(30, crossing + 1), { lo: 500, hi: 510 });
});

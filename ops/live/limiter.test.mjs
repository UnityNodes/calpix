import { test } from "node:test";
import assert from "node:assert/strict";
import { createLimiter } from "./limiter.mjs";

function harness(saved = null) {
  let now = 2_000_000;
  let stored = saved;
  const limiter = createLimiter({
    perAddressPerHour: 2,
    perDay: 4,
    clock: () => now,
    load: () => stored,
    save: (s) => {
      stored = JSON.parse(JSON.stringify(s));
    },
  });
  return { limiter, tick: (s) => (now += s), stored: () => stored };
}

test("an address gets its hourly number of grants and then waits", () => {
  const h = harness();
  assert.equal(h.limiter.take("1.1.1.1").ok, true);
  assert.equal(h.limiter.take("1.1.1.1").ok, true);
  const refused = h.limiter.take("1.1.1.1");
  assert.equal(refused.ok, false);
  assert.equal(refused.status, 429);
  h.tick(3601);
  assert.equal(h.limiter.take("1.1.1.1").ok, true);
});

test("all addresses together stop at the daily number", () => {
  const h = harness();
  for (let i = 0; i < 4; i++) assert.equal(h.limiter.take(`10.0.0.${i}`).ok, true);
  assert.equal(h.limiter.take("10.0.0.9").status, 429);
  h.tick(86401);
  assert.equal(h.limiter.take("10.0.0.9").ok, true);
});

test("a grant that failed is handed back", () => {
  const h = harness();
  const first = h.limiter.take("1.1.1.1");
  h.limiter.giveBack(first.ticket);
  assert.equal(h.limiter.take("1.1.1.1").ok, true);
  assert.equal(h.limiter.take("1.1.1.1").ok, true);
  assert.equal(h.limiter.take("1.1.1.1").ok, false);
});

test("grants survive a restart", () => {
  const h = harness();
  h.limiter.take("1.1.1.1");
  h.limiter.take("1.1.1.1");
  const again = harness(h.stored());
  assert.equal(again.limiter.take("1.1.1.1").ok, false);
  assert.equal(again.limiter.count(), 2);
});

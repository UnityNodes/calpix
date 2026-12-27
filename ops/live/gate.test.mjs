import { test } from "node:test";
import assert from "node:assert/strict";
import { createGate } from "./gate.mjs";

function harness() {
  let now = 1_000_000;
  const gate = createGate({ perMinute: 3, answersKept: 2, clock: () => now });
  return { gate, tick: (ms) => (now += ms) };
}

test("one address running out of tries does not stop another", () => {
  const { gate, tick } = harness();
  for (let i = 0; i < 3; i++) assert.equal(gate.tooMany("1.1.1.1"), false);
  assert.equal(gate.tooMany("1.1.1.1"), true);
  assert.equal(gate.tooMany("2.2.2.2"), false);
  tick(60_001);
  assert.equal(gate.tooMany("1.1.1.1"), false);
});

test("a repeated request for the same wallets gets the first answer and sends nothing again", async () => {
  const { gate } = harness();
  let sent = 0;
  const work = async () => ({ status: 200, body: { n: ++sent } });
  const [a, b] = await Promise.all([gate.once("pair", work), gate.once("pair", work)]);
  const c = await gate.once("pair", work);
  assert.equal(sent, 1);
  assert.deepEqual([a, b, c].map((x) => x.body.n), [1, 1, 1]);
});

test("a refused or failed request can be tried again", async () => {
  const { gate } = harness();
  assert.equal((await gate.once("pair", async () => ({ status: 503 }))).status, 503);
  await assert.rejects(gate.once("pair", async () => { throw new Error("rpc"); }));
  assert.equal((await gate.once("pair", async () => ({ status: 200 }))).status, 200);
});

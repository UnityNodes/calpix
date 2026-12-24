import assert from "node:assert/strict";
import { test } from "node:test";
import { isNotReady, judge, sampleHandles } from "./zama-pulse.ts";

const handle = (n: number) => `0x${n.toString(16).padStart(64, "0")}`;
const log = (tx: number, n: number) => ({ transactionHash: `0xtx${tx}`, data: handle(n) });

test("takes one value per transaction, so one busy transaction cannot decide the answer", () => {
  assert.deepEqual(sampleHandles([log(1, 1), log(1, 2), log(1, 3), log(2, 4)]), [handle(3), handle(4)]);
});

test("spreads the sample over the whole window, first and last included", () => {
  const picked = sampleHandles(Array.from({ length: 100 }, (_, i) => log(i, i + 1)));
  assert.equal(picked.length, 6);
  assert.equal(picked[0], handle(1));
  assert.equal(picked[5], handle(100));
});

test("ignores logs that do not carry a handle", () => {
  assert.deepEqual(sampleHandles([{ transactionHash: "0xa", data: "0x" }]), []);
});

test("says ok only when more than half of the sample arrived", () => {
  const asked = [1, 2, 3, 4].map(handle);
  assert.equal(judge(asked, asked.slice(0, 3)), "ok");
  assert.equal(judge(asked, asked.slice(0, 2)), "delayed");
  assert.equal(judge(asked, []), "delayed");
});

test("does not claim an outage from too little traffic", () => {
  assert.equal(judge([handle(1), handle(2)], []), "unknown");
});

test("recognises the relayer's answer for a value that is not ready", () => {
  assert.equal(isNotReady("Relayer API error [readiness_check_timed_out]: Ciphertext not ready for decryption on the gateway chain"), true);
  assert.equal(isNotReady("User rejected the request"), false);
});

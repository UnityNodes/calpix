import { test } from "node:test";
import assert from "node:assert/strict";
import { createLiveRun, IDLE_SECONDS, MAX_RUN_SECONDS, STARTS_PER_DAY, STARTS_PER_HOUR_PER_IP, TRIES_PER_STEP } from "./machine.mjs";

function harness({ fail = {}, ready = async () => ({ ok: true }), saved = null, explain } = {}) {
  const calls = [];
  const reports = [];
  let now = 1_000_000;
  let stored = saved;
  const step = (action, key, out = {}) => ({
    key,
    label: `${action} ${key}`,
    work: async (data) => {
      calls.push(`${action}:${key}`);
      if (fail[`${action}:${key}`]) {
        fail[`${action}:${key}`] -= 1;
        throw new Error(`${key} broke`);
      }
      return { hash: `0x${action}${key}`, ...out, seen: data.id };
    },
  });
  const plans = {
    start: () => [step("start", "price"), step("start", "open", { data: { id: 7 } }), step("start", "accept")],
    fund: () => [step("fund", "post"), step("fund", "draw")],
    check: () => [step("check", "request"), step("check", "read", { said: "covered" })],
    drop: () => [step("drop", "price"), step("drop", "settle", { data: { cureDeadline: 1_000_500 } })],
    topup: () => [step("topup", "post")],
    lapse: () => [step("lapse", "liquidate")],
    repay: () => [step("repay", "repay")],
    cleanup: () => [step("cleanup", "close")],
  };
  const live = createLiveRun({
    plans,
    ready,
    clock: () => now,
    load: () => stored,
    save: (s) => {
      stored = JSON.parse(JSON.stringify(s));
    },
    report: (m) => reports.push(m),
    explain,
  });
  const go = async (action, owner = "alice", ip = "1.1.1.1") => {
    const res = await live.act(action, owner, ip);
    if (res.done) await res.done;
    return res;
  };
  return { live, go, calls, reports, tick: (s) => (now += s), stored: () => stored };
}

test("a visitor starts a run and it reaches the open stage with transaction links", async () => {
  const h = harness();
  assert.equal(h.live.active(), false);
  const res = await h.go("start");
  assert.equal(res.ok, true);
  assert.equal(h.live.active(), true);
  const view = h.live.view("alice");
  assert.equal(view.stage, "open");
  assert.equal(view.id, 7);
  assert.equal(view.mine, true);
  assert.deepEqual(view.next, ["fund", "abandon"]);
  assert.deepEqual(
    view.steps[0].items.map((i) => [i.state, i.hash]),
    [
      ["done", "0xstartprice"],
      ["done", "0xstartopen"],
      ["done", "0xstartaccept"],
    ],
  );
});

test("another visitor can watch but cannot act or start while a run is live", async () => {
  const h = harness();
  await h.go("start");
  const view = h.live.view("bob");
  assert.equal(view.mine, false);
  assert.deepEqual(view.next, []);
  assert.match(view.blocked, /someone else/i);
  assert.equal((await h.go("fund", "bob")).status, 403);
  assert.equal((await h.go("start", "bob", "2.2.2.2")).status, 409);
});

test("an action out of order is refused", async () => {
  const h = harness();
  await h.go("start");
  assert.equal((await h.go("drop")).status, 409);
  assert.equal((await h.go("nonsense")).status, 400);
});

test("a failed sub-step keeps the stage, and the retry skips what already went through", async () => {
  const h = harness({ fail: { "fund:draw": 1 } });
  await h.go("start");
  await h.go("fund");
  let view = h.live.view("alice");
  assert.equal(view.stage, "open");
  assert.match(view.error, /draw broke/);
  assert.deepEqual(view.steps[1].items.map((i) => i.state), ["done", "failed"]);
  await h.go("fund");
  view = h.live.view("alice");
  assert.equal(view.stage, "active");
  assert.equal(view.error, null);
  assert.equal(h.calls.filter((c) => c === "fund:post").length, 1);
  assert.equal(h.calls.filter((c) => c === "fund:draw").length, 2);
});

test("a start that failed can be pressed again without counting as a new run", async () => {
  const h = harness({ fail: { "start:open": 1 } });
  await h.go("start");
  let view = h.live.view("alice");
  assert.equal(view.stage, null);
  assert.deepEqual(view.next, ["start", "abandon"]);
  await h.go("start");
  view = h.live.view("alice");
  assert.equal(view.stage, "open");
  assert.equal(view.count, 1);
  assert.equal(h.calls.filter((c) => c === "start:price").length, 1);
});

test("a step that keeps failing can only be abandoned after the allowed tries", async () => {
  const h = harness({ fail: { "fund:draw": 99 } });
  await h.go("start");
  for (let i = 0; i < TRIES_PER_STEP; i++) assert.equal((await h.go("fund")).ok, true);
  assert.deepEqual(h.live.view("alice").next, ["abandon"]);
  assert.equal((await h.go("fund")).status, 409);
  assert.equal(h.calls.filter((c) => c === "fund:draw").length, TRIES_PER_STEP);
  assert.equal((await h.go("abandon")).ok, true);
});

test("the visitor sees the explained error, not the raw one", async () => {
  const h = harness({ fail: { "fund:draw": 1 }, explain: () => "A network call failed." });
  await h.go("start");
  await h.go("fund");
  assert.equal(h.live.view("alice").error, "A network call failed.");
});

test("data from one sub-step reaches the next and what a party learned is shown", async () => {
  const h = harness();
  for (const a of ["start", "fund", "check", "drop"]) await h.go(a);
  const view = h.live.view("alice");
  assert.equal(view.cureDeadline, 1_000_500);
  assert.equal(view.steps[2].items[1].said, "covered");
  assert.deepEqual(view.next, ["topup", "lapse", "abandon"]);
});

test("both endings finish the run and free the demo for the next visitor", async () => {
  for (const path of [["topup", "repay", "closed"], ["lapse", "liquidated"]]) {
    const h = harness();
    for (const a of ["start", "fund", "check", "drop"]) await h.go(a);
    const end = path.pop();
    for (const a of path) await h.go(a);
    assert.equal(h.live.view("alice").stage, end);
    assert.deepEqual(h.live.view("bob").next, ["start"]);
    assert.equal((await h.go("start", "bob", "2.2.2.2")).ok, true);
  }
});

test("a run left idle is closed by the janitor and the next visitor can start", async () => {
  const h = harness();
  await h.go("start");
  await h.go("fund");
  h.tick(IDLE_SECONDS + 1);
  await h.live.tick();
  assert.ok(h.calls.includes("cleanup:close"));
  assert.equal(h.live.view("bob").stage, "cancelled");
  assert.equal((await h.go("start", "bob", "2.2.2.2")).ok, true);
});

test("the owner's open page keeps a run alive, but not past the hard limit", async () => {
  const h = harness();
  await h.go("start");
  for (let t = 0; t <= MAX_RUN_SECONDS; t += 60) {
    h.tick(60);
    h.live.view("alice");
    await h.live.tick();
  }
  assert.equal(h.live.view("alice").stage, "cancelled");
});

test("the owner can abandon a run, which closes the agreement", async () => {
  const h = harness();
  await h.go("start");
  await h.go("abandon");
  assert.equal(h.live.view("alice").stage, "cancelled");
  assert.ok(h.calls.includes("cleanup:close"));
  assert.equal(h.live.active(), false);
});

test("a cleanup that fails marks the run stuck, reports it and still frees the demo", async () => {
  const h = harness({ fail: { "cleanup:close": 5 } });
  await h.go("start");
  h.tick(IDLE_SECONDS + 1);
  await h.live.tick();
  assert.equal(h.live.view("bob").stage, "stuck");
  assert.equal(h.reports.length, 1);
  assert.equal((await h.go("start", "bob", "2.2.2.2")).ok, true);
});

test("one address cannot start more than the hourly limit", async () => {
  const h = harness();
  for (let i = 0; i < STARTS_PER_HOUR_PER_IP; i++) {
    assert.equal((await h.go("start")).ok, true);
    await h.go("abandon");
  }
  const res = await h.go("start");
  assert.equal(res.status, 429);
  h.tick(3601);
  assert.equal((await h.go("start")).ok, true);
});

test("the demo stops after the daily number of runs", async () => {
  const h = harness();
  for (let i = 0; i < STARTS_PER_DAY; i++) {
    assert.equal((await h.go("start", `v${i}`, `10.0.0.${i}`)).ok, true);
    await h.go("abandon", `v${i}`);
  }
  assert.equal((await h.go("start", "late", "10.9.9.9")).status, 429);
});

test("a start is refused with the reason when the demo wallets are not ready", async () => {
  const h = harness({ ready: async () => ({ ok: false, reason: "The demo wallets are out of test BNB." }) });
  const res = await h.go("start");
  assert.equal(res.status, 503);
  assert.match(res.error, /out of test BNB/);
  assert.equal(h.live.view("alice").stage, null);
});

test("two starts at the same moment produce one run", async () => {
  const h = harness();
  const [a, b] = await Promise.all([h.live.act("start", "alice", "1.1.1.1"), h.live.act("start", "bob", "2.2.2.2")]);
  await Promise.all([a.done, b.done]);
  assert.deepEqual([a.ok, b.ok].sort(), [false, true]);
});

test("a restart in the middle of a step leaves the run retryable", async () => {
  const saved = {
    count: 1,
    starts: [],
    run: {
      n: 1,
      owner: "alice",
      id: 7,
      stage: "open",
      startedAt: 999_990,
      touchedAt: 999_990,
      busy: "fund",
      error: null,
      done: ["start:price", "start:open", "start:accept", "fund:post"],
      data: { id: 7 },
      steps: { fund: { items: [{ key: "post", label: "fund post", state: "done" }, { key: "draw", label: "fund draw", state: "running" }] } },
    },
  };
  const h = harness({ saved });
  const view = h.live.view("alice");
  assert.equal(view.busy, null);
  assert.match(view.error, /restarted/);
  assert.equal(view.steps[0].items[1].state, "failed");
  await h.go("fund");
  assert.equal(h.live.view("alice").stage, "active");
  assert.ok(!h.calls.includes("fund:post"));
});

test("the view never exposes the owner token", async () => {
  const h = harness();
  await h.go("start", "secret-token");
  assert.ok(!JSON.stringify(h.live.view("bob")).includes("secret-token"));
});

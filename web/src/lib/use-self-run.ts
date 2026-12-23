"use client";

import { useSyncExternalStore } from "react";
import { EMPTY, FLOW, PLANS, type Action, type Item, type Run } from "./self-run";
import { explain } from "./tx";

type State = { run: Run; busy: Action | null };

const STORE_KEY = "calpix.self-run.v1";
const SERVER: State = { run: EMPTY, busy: null };
const listeners = new Set<() => void>();
let state: State | null = null;

function interrupted(run: Run): Run {
  const steps = Object.fromEntries(
    Object.entries(run.steps).map(([action, items]) => [action, items.map((i) => (i.state === "running" ? { ...i, state: "failed" as const } : i))]),
  );
  const cut = Object.values(run.steps).some((items) => items.some((i) => i.state === "running"));
  return { ...run, steps, error: cut ? "The page was reloaded in the middle of this step." : run.error };
}

function load(): State {
  try {
    const saved = sessionStorage.getItem(STORE_KEY);
    return { run: saved ? interrupted({ ...EMPTY, ...JSON.parse(saved) }) : EMPTY, busy: null };
  } catch {
    return SERVER;
  }
}

function current() {
  state ??= load();
  return state;
}

function commit(next: Partial<State>) {
  state = { ...current(), ...next };
  if (next.run) {
    try {
      sessionStorage.setItem(STORE_KEY, JSON.stringify(next.run));
    } catch {}
  }
  listeners.forEach((notify) => notify());
}

function subscribe(notify: () => void) {
  listeners.add(notify);
  return () => listeners.delete(notify);
}

function setItem(action: Action, key: string, change: Partial<Item>, rest: Partial<Run> = {}) {
  const run = current().run;
  const items = (run.steps[action] ?? []).map((i) => (i.key === key ? { ...i, ...change } : i));
  commit({ run: { ...run, ...rest, steps: { ...run.steps, [action]: items } } });
}

async function act(action: Action) {
  const { run, busy } = current();
  if (busy || !FLOW[action].from.includes(run.stage)) return;
  const plan = PLANS[action];
  const before = run.steps[action] ?? [];
  const items: Item[] = plan.map((sub) => {
    const kept = before.find((i) => i.key === sub.key);
    return kept?.state === "done" ? kept : { key: sub.key, label: sub.label, state: "todo" };
  });
  commit({ busy: action, run: { ...run, error: null, steps: { ...run.steps, [action]: items } } });
  for (const sub of plan) {
    const tag = `${action}:${sub.key}`;
    if (current().run.done.includes(tag)) continue;
    setItem(action, sub.key, { state: "running" });
    try {
      const out = await sub.work(current().run);
      setItem(action, sub.key, { state: "done", hash: out.hash, said: out.said }, { ...out.patch, done: [...current().run.done, tag] });
    } catch (e) {
      setItem(action, sub.key, { state: "failed" }, { error: explain(e) });
      commit({ busy: null });
      return;
    }
  }
  commit({ busy: null, run: { ...current().run, stage: FLOW[action].to } });
}

function reset() {
  if (current().busy) return;
  commit({ run: EMPTY });
}

export function useSelfRun() {
  const snapshot = useSyncExternalStore(subscribe, current, () => SERVER);
  return { ...snapshot, act, reset };
}

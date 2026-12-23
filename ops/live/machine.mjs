export const IDLE_SECONDS = 240;
export const MAX_RUN_SECONDS = 900;
export const STARTS_PER_HOUR_PER_IP = 3;
export const STARTS_PER_DAY = 25;
export const TRIES_PER_STEP = 3;

const HOUR = 3600;
const DAY = 86400;

const FLOW = {
  start: { from: [], to: "open" },
  fund: { from: ["open"], to: "active" },
  check: { from: ["active"], to: "checked" },
  drop: { from: ["checked"], to: "called" },
  topup: { from: ["called"], to: "cured" },
  lapse: { from: ["called"], to: "liquidated" },
  repay: { from: ["cured"], to: "closed" },
  cleanup: { from: [], to: "cancelled" },
};
const ORDER = ["start", "fund", "check", "drop", "topup", "lapse", "repay", "cleanup"];
const ENDED = new Set(["closed", "liquidated", "cancelled", "stuck"]);

const TOO_MANY_TRIES = "This step failed several times. Stop this run and start a new one.";

const refuse = (status, error) => ({ ok: false, status, error });
const ended = (run) => !run || ENDED.has(run.stage);

const plainMessage = (e) => String(e?.shortMessage ?? e?.message ?? e).slice(0, 300);

export function createLiveRun({ plans, ready, clock, load, save, report, explain = plainMessage }) {
  let state = recover(load() ?? { run: null, starts: [], count: 0 });
  let locked = false;

  function recover(loaded) {
    const run = loaded.run && { tries: {}, ...loaded.run };
    if (!run?.busy) return { ...loaded, run };
    const steps = Object.fromEntries(
      Object.entries(run.steps).map(([action, step]) => [
        action,
        { ...step, items: step.items.map((i) => (i.state === "running" ? { ...i, state: "failed" } : i)) },
      ]),
    );
    return {
      ...loaded,
      run: { ...run, steps, busy: null, error: "The server restarted in the middle of this step. Press the button again." },
    };
  }

  function commit(next) {
    state = next;
    save(state);
  }

  const patchRun = (patch) => commit({ ...state, run: { ...state.run, ...patch } });

  function patchItem(action, key, patch) {
    const step = state.run.steps[action];
    const items = step.items.map((i) => (i.key === key ? { ...i, ...patch } : i));
    patchRun({ steps: { ...state.run.steps, [action]: { ...step, items } } });
  }

  function available(run, owner) {
    if (ended(run)) return ["start"];
    if (run.busy || run.owner !== owner) return [];
    const open = run.stage === null ? ["start"] : ORDER.filter((a) => FLOW[a].from.includes(run.stage));
    return [...open.filter((a) => (run.tries[a] ?? 0) < TRIES_PER_STEP), "abandon"];
  }

  async function execute(action) {
    const plan = plans[action](state.run.data);
    const done = new Set(state.run.done);
    const items = plan.map(({ key, label }) => {
      const before = state.run.steps[action]?.items.find((i) => i.key === key);
      return done.has(`${action}:${key}`) && before ? before : { key, label, state: "todo" };
    });
    patchRun({ busy: action, error: null, steps: { ...state.run.steps, [action]: { items } } });
    for (const { key, work } of plan) {
      if (done.has(`${action}:${key}`)) continue;
      patchItem(action, key, { state: "running" });
      try {
        const out = (await work(state.run.data)) ?? {};
        const data = { ...state.run.data, ...out.data };
        patchItem(action, key, { state: "done", hash: out.hash, said: out.said, ...(out.label ? { label: out.label } : {}) });
        patchRun({ data, id: data.id ?? state.run.id, done: [...state.run.done, `${action}:${key}`] });
      } catch (e) {
        patchItem(action, key, { state: "failed" });
        const message = explain(e);
        if (action === "cleanup") {
          patchRun({ busy: null, stage: "stuck", error: message });
          report(`Calpix live run #${state.run.n} (agreement ${state.run.id ?? "none"}) could not be closed: ${message}`);
        } else {
          patchRun({ busy: null, error: message });
        }
        return;
      }
    }
    patchRun({ busy: null, error: null, stage: FLOW[action].to, touchedAt: clock() });
  }

  function begin(action) {
    const tries = { ...state.run.tries, [action]: (state.run.tries[action] ?? 0) + 1 };
    patchRun({ busy: action, error: null, touchedAt: clock(), tries });
    return { ok: true, done: execute(action) };
  }

  async function start(owner, ip) {
    const now = clock();
    const starts = state.starts.filter((s) => s.at > now - DAY);
    if (starts.length >= STARTS_PER_DAY) {
      return refuse(429, "The live demo has reached its limit of runs for today. The recorded runs are on the Agreements page.");
    }
    if (starts.filter((s) => s.ip === ip && s.at > now - HOUR).length >= STARTS_PER_HOUR_PER_IP) {
      return refuse(429, "This address has started several runs in the last hour. Try again later, or open a recorded run on the Agreements page.");
    }
    const state_ = await ready();
    if (!state_.ok) return refuse(503, state_.reason);
    const run = {
      n: state.count + 1,
      owner,
      id: null,
      stage: null,
      startedAt: now,
      touchedAt: now,
      busy: "start",
      error: null,
      done: [],
      tries: {},
      data: {},
      steps: {},
    };
    commit({ count: run.n, starts: [...starts, { at: now, ip }], run });
    return begin("start");
  }

  async function act(action, owner, ip) {
    if (action !== "abandon" && (!Object.hasOwn(FLOW, action) || action === "cleanup")) return refuse(400, "Unknown step.");
    if (locked || state.run?.busy) return refuse(409, "A step is still running. Wait for it to finish.");
    const run = state.run;
    if (action === "start" && (ended(run) || (run.stage === null && run.owner === owner))) {
      if (!ended(run)) return available(run, owner).includes("start") ? begin("start") : refuse(409, TOO_MANY_TRIES);
      locked = true;
      try {
        return await start(owner, ip);
      } finally {
        locked = false;
      }
    }
    if (ended(run)) return refuse(409, "There is no run in progress. Start one.");
    if (run.owner !== owner) {
      return action === "start"
        ? refuse(409, "Someone else is running the demo right now. It frees up when they finish.")
        : refuse(403, "This run belongs to another visitor. You can watch it here.");
    }
    if (action === "abandon") return begin("cleanup");
    if (!FLOW[action].from.includes(run.stage)) return refuse(409, "That step is not next in this run.");
    if ((run.tries[action] ?? 0) >= TRIES_PER_STEP) return refuse(409, TOO_MANY_TRIES);
    return begin(action);
  }

  async function tick() {
    const run = state.run;
    if (locked || ended(run) || run.busy) return;
    const now = clock();
    if (now - run.touchedAt <= IDLE_SECONDS && now - run.startedAt <= MAX_RUN_SECONDS) return;
    await begin("cleanup").done;
  }

  function view(owner) {
    const run = state.run;
    const mine = Boolean(run) && run.owner === owner;
    if (mine && !ended(run)) state = { ...state, run: { ...run, touchedAt: clock() } };
    const live = !ended(run);
    return {
      stage: run?.stage ?? null,
      started: Boolean(run),
      id: run?.id ?? null,
      busy: run?.busy ?? null,
      mine,
      error: run?.error ?? null,
      cureDeadline: run?.data.cureDeadline ?? null,
      steps: run ? ORDER.filter((a) => run.steps[a]).map((action) => ({ action, items: run.steps[action].items })) : [],
      next: available(run, owner),
      blocked: live && !mine ? "Someone else is running the demo right now. You can watch each step here; it frees up when they finish or go quiet for a few minutes." : null,
      endsBy: live ? run.startedAt + MAX_RUN_SECONDS : null,
      count: state.count,
    };
  }

  return { act, tick, view, active: () => !ended(state.run) };
}

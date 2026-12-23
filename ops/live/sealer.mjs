import { Worker } from "node:worker_threads";
import { log, within } from "../lib.mjs";

export const SEALED_NAMES = ["terms", "collateral", "topUp", "repay", "seizedBack", "loanBack", "feeBack"];
const SEALED_MAX_AGE_MS = 2 * 3600 * 1000;
const SEAL_WAIT_MS = 120_000;

const prepared = new Map();
const waiting = new Map();
let worker = null;
let seq = 0;
let warming = false;

function failAll(reason) {
  for (const { reject } of waiting.values()) reject(new Error(reason));
  waiting.clear();
  worker = null;
}

function thread() {
  if (worker) return worker;
  const started = new Worker(new URL("./seal-worker.mjs", import.meta.url));
  started.on("message", ({ seq: id, value, error }) => {
    const job = waiting.get(id);
    if (!job) return;
    waiting.delete(id);
    if (error) job.reject(new Error(error));
    else job.resolve(value);
  });
  started.on("error", (e) => {
    log(`live: the encryption thread failed: ${e.message}`);
    if (worker === started) failAll("the encryption thread failed");
  });
  started.on("exit", () => {
    if (worker === started) failAll("the encryption thread stopped");
  });
  worker = started;
  return started;
}

function encryptNow(name) {
  const id = ++seq;
  const answer = new Promise((resolve, reject) => waiting.set(id, { resolve, reject }));
  thread().postMessage({ seq: id, name });
  return within(answer, SEAL_WAIT_MS, `encrypting ${name}`).finally(() => waiting.delete(id));
}

const fresh = (entry) => Boolean(entry) && Date.now() - entry.at < SEALED_MAX_AGE_MS;

export async function sealed(name) {
  const entry = prepared.get(name);
  prepared.delete(name);
  if (fresh(entry)) {
    try {
      return await entry.value;
    } catch (e) {
      log(`live: a prepared ciphertext for ${name} failed, encrypting now: ${e.message}`);
    }
  }
  return encryptNow(name);
}

export async function warm(busy) {
  if (warming) return;
  warming = true;
  try {
    for (const name of SEALED_NAMES) {
      if (busy()) return;
      if (fresh(prepared.get(name))) continue;
      const value = encryptNow(name);
      prepared.set(name, { value, at: Date.now() });
      await value.catch((e) => {
        prepared.delete(name);
        log(`live: preparing ${name} failed: ${e.message}`);
      });
    }
  } finally {
    warming = false;
  }
}

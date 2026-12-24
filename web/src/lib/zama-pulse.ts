export type PulseState = "ok" | "delayed" | "unknown";
export type Pulse = { state: PulseState; checkedAt: number };
export type AllowedLog = { transactionHash: string; data: string };

export const SAMPLE = 6;
export const MIN_SAMPLE = 3;

const HANDLE = /^0x[0-9a-f]{64}$/i;
const NOT_READY = /readiness_check_timed_out|not ready for decryption/i;

export function sampleHandles(logs: AllowedLog[], size = SAMPLE) {
  const perTx = new Map(logs.filter((l) => HANDLE.test(l.data)).map((l) => [l.transactionHash, l.data.toLowerCase()]));
  const handles = [...new Set(perTx.values())];
  if (handles.length <= size) return handles;
  const step = (handles.length - 1) / (size - 1);
  return Array.from({ length: size }, (_, i) => handles[Math.round(i * step)]);
}

export function judge(asked: string[], ready: string[]): PulseState {
  if (asked.length < MIN_SAMPLE) return "unknown";
  const known = new Set(ready.map((h) => h.toLowerCase()));
  const arrived = asked.filter((h) => known.has(h.toLowerCase())).length;
  return arrived * 2 > asked.length ? "ok" : "delayed";
}

export function isNotReady(text: string) {
  return NOT_READY.test(text);
}

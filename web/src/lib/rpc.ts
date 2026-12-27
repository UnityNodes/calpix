import { fallback, http, shouldThrow, type Transport } from "viem";

const BUSY_NODE = /txpool is full|transaction pool is full|too many requests/i;
const NODE_TIMEOUT_MS = 12_000;

export function isNodeBusy(error: unknown): boolean {
  if (!(error instanceof Error)) return false;
  const details = "details" in error ? String(error.details) : "";
  return BUSY_NODE.test(`${error.message} ${details}`) || isNodeBusy(error.cause);
}

export function acrossNodes(nodes: Transport[]) {
  return fallback(nodes, { rank: false, shouldThrow: (error) => !isNodeBusy(error) && shouldThrow(error) });
}

export const transportFor = (urls: string[]) => acrossNodes(urls.map((url) => http(url, { retryCount: 1, timeout: NODE_TIMEOUT_MS })));

export async function whileNodesBusy<T>(work: () => Promise<T>, tries: number, pauseMs: number): Promise<T> {
  for (let left = tries; ; left--) {
    try {
      return await work();
    } catch (error) {
      if (left <= 1 || !isNodeBusy(error)) throw error;
      await new Promise((resolve) => setTimeout(resolve, pauseMs));
    }
  }
}

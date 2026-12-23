import { COLLATERAL_SCALE, UNITS } from "./config";

const plain = new Intl.NumberFormat("en-US", { maximumFractionDigits: 6 });
const usd = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 2 });

const DAY = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });
const MOMENT = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", second: "2-digit", timeZone: "UTC" });

export const day = (seconds: number) => DAY.format(new Date(seconds * 1000));
export const moment = (seconds: number) => `${MOMENT.format(new Date(seconds * 1000))} UTC`;

export function short(address: string) {
  return `${address.slice(0, 6)}…${address.slice(-4)}`;
}

export function units(v: bigint) {
  return plain.format(Number(v) / Number(UNITS));
}

export function bnbFromUnits(v: bigint) {
  return plain.format(Number(v * COLLATERAL_SCALE) / 1e18);
}

export function dollars(v: number) {
  return usd.format(v);
}

export function pct(bps: bigint | number) {
  return `${(Number(bps) / 100).toFixed(Number(bps) % 100 === 0 ? 0 : 1)}%`;
}

export function duration(seconds: number) {
  if (seconds <= 0) return "0s";
  const d = Math.floor(seconds / 86400);
  const h = Math.floor((seconds % 86400) / 3600);
  const m = Math.floor((seconds % 3600) / 60);
  const s = seconds % 60;
  if (d > 0) return `${d}d ${h}h`;
  if (h > 0) return m ? `${h}h ${String(m).padStart(2, "0")}m` : `${h}h`;
  if (m > 0) return s ? `${m}m ${String(s).padStart(2, "0")}s` : `${m}m`;
  return `${s}s`;
}

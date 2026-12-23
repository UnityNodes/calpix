import { isIP } from "node:net";
import { headers } from "next/headers";
import { NextResponse } from "next/server";
import { isAddress } from "viem";

export const dynamic = "force-dynamic";

const RUNNER = process.env.LIVE_RUNNER_URL ?? "http://127.0.0.1:3141";
const GRANT_TIMEOUT_MS = 120_000;
const STATE_TIMEOUT_MS = 8000;
const IPV6_NETWORK_GROUPS = 4;
const IPV6_GROUPS = 8;
const OFFLINE = { offline: true, error: "The demo cannot hand out test funds right now. The recorded runs still decrypt without a wallet." };

function bucketOf(address: string) {
  if (!isIP(address)) return "";
  if (!address.includes(":")) return address;
  const [headPart, tailPart = ""] = address.toLowerCase().split("::");
  const front = headPart ? headPart.split(":") : [];
  const back = tailPart ? tailPart.split(":") : [];
  const groups = address.includes("::") ? [...front, ...Array(Math.max(0, IPV6_GROUPS - front.length - back.length)).fill("0"), ...back] : front;
  return groups
    .slice(0, IPV6_NETWORK_GROUPS)
    .map((g) => g.replace(/^0+(?=.)/, ""))
    .join(":");
}

async function runner(init: RequestInit, timeout: number) {
  const res = await fetch(`${RUNNER}/grant`, { ...init, cache: "no-store", signal: AbortSignal.timeout(timeout) });
  return NextResponse.json(await res.json(), { status: res.status, headers: { "cache-control": "no-store" } });
}

export async function GET() {
  try {
    return await runner({}, STATE_TIMEOUT_MS);
  } catch {
    return NextResponse.json(OFFLINE, { status: 503 });
  }
}

export async function POST(request: Request) {
  const head = await headers();
  const origin = head.get("origin");
  const host = head.get("x-forwarded-host") ?? head.get("host");
  if (!origin || !host || !URL.canParse(origin) || new URL(origin).host !== host) {
    return NextResponse.json({ error: "Open this page on the Calpix site to run the demo." }, { status: 403 });
  }
  const body = (await request.json().catch(() => null)) as { lender?: unknown; borrower?: unknown } | null;
  const { lender, borrower } = body ?? {};
  if (typeof lender !== "string" || typeof borrower !== "string" || !isAddress(lender) || !isAddress(borrower)) {
    return NextResponse.json({ error: "Bad request." }, { status: 400 });
  }
  const ip = bucketOf((head.get("cf-connecting-ip") ?? head.get("x-forwarded-for") ?? "").split(",")[0].trim());
  if (!ip) return NextResponse.json({ error: "The demo could not tell where this request came from." }, { status: 400 });
  try {
    return await runner({ method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ lender, borrower, ip }) }, GRANT_TIMEOUT_MS);
  } catch {
    return NextResponse.json(OFFLINE, { status: 503 });
  }
}

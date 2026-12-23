import { randomUUID } from "node:crypto";
import { isIP } from "node:net";
import { cookies, headers } from "next/headers";
import { NextResponse } from "next/server";

export const dynamic = "force-dynamic";

const RUNNER = process.env.LIVE_RUNNER_URL ?? "http://127.0.0.1:3141";
const COOKIE = "calpix_live";
const COOKIE_SECONDS = 86400;
const RUNNER_TIMEOUT_MS = 8000;
const ACTIONS = new Set(["start", "fund", "check", "drop", "topup", "lapse", "repay", "abandon"]);
const OFFLINE = { offline: true, error: "The live run is offline right now. The recorded runs still decrypt without a wallet." };

const OWNER = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/;
const IPV6_NETWORK_GROUPS = 4;

function bucketOf(address: string) {
  if (!isIP(address)) return "";
  return address.includes(":") ? address.split(":").slice(0, IPV6_NETWORK_GROUPS).join(":") : address;
}

async function runner(path: string, init?: RequestInit) {
  const res = await fetch(`${RUNNER}${path}`, { ...init, cache: "no-store", signal: AbortSignal.timeout(RUNNER_TIMEOUT_MS) });
  return NextResponse.json(await res.json(), { status: res.status, headers: { "cache-control": "no-store" } });
}

export async function GET() {
  const known = (await cookies()).get(COOKIE)?.value ?? "";
  const owner = OWNER.test(known) ? known : "";
  try {
    return await runner(`/state?owner=${encodeURIComponent(owner)}`);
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

  const body = (await request.json().catch(() => null)) as { action?: unknown } | null;
  const action = body?.action;
  if (typeof action !== "string" || !ACTIONS.has(action)) return NextResponse.json({ error: "Unknown step." }, { status: 400 });

  const jar = await cookies();
  const known = jar.get(COOKIE)?.value;
  const owner = known && OWNER.test(known) ? known : randomUUID();
  const ip = bucketOf((head.get("cf-connecting-ip") ?? head.get("x-forwarded-for") ?? "").split(",")[0].trim());
  if (!ip) return NextResponse.json({ error: "The demo could not tell where this request came from." }, { status: 400 });
  try {
    const res = await runner("/act", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ action, owner, ip }),
    });
    res.cookies.set(COOKIE, owner, { httpOnly: true, sameSite: "lax", secure: process.env.NODE_ENV === "production", maxAge: COOKIE_SECONDS, path: "/" });
    return res;
  } catch {
    return NextResponse.json(OFFLINE, { status: 503 });
  }
}

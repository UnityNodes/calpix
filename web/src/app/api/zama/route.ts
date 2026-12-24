import { NextResponse } from "next/server";
import { pulse } from "@/lib/zama-pulse-server";

export const dynamic = "force-dynamic";

export async function GET() {
  return NextResponse.json(await pulse(), { headers: { "cache-control": "no-store" } });
}

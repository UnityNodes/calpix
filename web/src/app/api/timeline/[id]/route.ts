import { NextResponse } from "next/server";
import { timeline } from "@/lib/timeline-server";

export const dynamic = "force-dynamic";

export async function GET(_request: Request, context: { params: Promise<{ id: string }> }) {
  const { id } = await context.params;
  if (!/^\d{1,9}$/.test(id)) return NextResponse.json({ error: "Unknown agreement" }, { status: 400 });
  try {
    return NextResponse.json({ entries: await timeline(id) });
  } catch {
    return NextResponse.json({ error: "The public record could not be read right now" }, { status: 502 });
  }
}

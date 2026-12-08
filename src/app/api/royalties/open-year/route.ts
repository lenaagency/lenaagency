import { NextResponse } from "next/server";
import { auth } from "@/auth";
import { openRoyaltyYear, royaltyReportConfigured } from "@/lib/royalty-report-sheet";

/** Admin opens a reporting year: one operational row per master contract. */
export async function POST(req: Request) {
  const session = await auth();
  if (!session?.user?.email || session.user.role !== "admin") {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }
  if (!royaltyReportConfigured()) {
    return NextResponse.json({ error: "ROYALTY_REPORT_SCRIPT_URL is not set" }, { status: 503 });
  }
  const body = (await req.json().catch(() => null)) as { year?: string } | null;
  const year = String(body?.year || new Date().getFullYear());
  try {
    const added = await openRoyaltyYear(year);
    return NextResponse.json({ ok: true, year, added });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Open year failed";
    return NextResponse.json({ error: message }, { status: 502 });
  }
}

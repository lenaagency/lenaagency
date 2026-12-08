import { NextResponse } from "next/server";
import { auth } from "@/auth";
import { approveRoyaltyRows, royaltyReportConfigured } from "@/lib/royalty-report-sheet";

/** Admin marks 입력완료 rows as 승인. */
export async function POST(req: Request) {
  const session = await auth();
  if (!session?.user?.email || session.user.role !== "admin") {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }
  if (!royaltyReportConfigured()) {
    return NextResponse.json({ error: "ROYALTY_REPORT_SCRIPT_URL is not set" }, { status: 503 });
  }
  const body = (await req.json().catch(() => null)) as {
    year?: string;
    sourceRows?: string[];
  } | null;
  const year = String(body?.year || "");
  const sourceRows = (body?.sourceRows || []).map((id) => String(id).trim()).filter(Boolean);
  if (!year || !sourceRows.length) {
    return NextResponse.json({ error: "year and sourceRows required" }, { status: 400 });
  }
  try {
    const approved = await approveRoyaltyRows(year, sourceRows);
    return NextResponse.json({ ok: true, approved });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Approve failed";
    return NextResponse.json({ error: message }, { status: 502 });
  }
}

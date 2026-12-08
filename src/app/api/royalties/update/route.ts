import { NextResponse } from "next/server";
import { auth } from "@/auth";
import { filterRoyaltyRows } from "@/lib/royalty-report";
import {
  loadRoyaltySnapshot,
  royaltyReportConfigured,
  submitRoyaltyReport,
} from "@/lib/royalty-report-sheet";

/**
 * Publisher marks one of their contracts 입력완료 and may set 판매부수.
 * The sheet write is refused unless publisher_id matches the session.
 */
export async function POST(req: Request) {
  const session = await auth();
  if (!session?.user?.email) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const role = session.user.role ?? "publisher";
  if (role !== "admin" && role !== "publisher") {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }
  if (!royaltyReportConfigured()) {
    return NextResponse.json(
      { error: "ROYALTY_REPORT_SCRIPT_URL is not set" },
      { status: 503 }
    );
  }

  const body = (await req.json().catch(() => null)) as {
    sourceRow?: string;
    contractId?: string;
    format?: string;
    salesQty?: number | null;
  } | null;
  const sourceRow = String(body?.sourceRow || "").trim();
  const contractId = String(body?.contractId || "").trim();
  const format = String(body?.format || "").trim();
  if (!sourceRow && !(contractId && format)) {
    return NextResponse.json({ error: "contract required" }, { status: 400 });
  }

  const publisherId = session.user.org ?? "";
  const snapshot = await loadRoyaltySnapshot(true);
  const visible = filterRoyaltyRows(snapshot.contracts, role, publisherId);
  const row = visible.find(
    (item) =>
      (sourceRow && item.sourceRow === sourceRow) ||
      (contractId && format && item.contractId === contractId && item.format === format)
  );
  if (!row || !row.publisherId) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }

  let salesQty: number | null = null;
  if (body?.salesQty != null && String(body.salesQty).trim() !== "") {
    salesQty = Number(body.salesQty);
    if (!Number.isFinite(salesQty) || salesQty < 0) {
      return NextResponse.json({ error: "invalid salesQty" }, { status: 400 });
    }
  }

  try {
    const submittedAt = await submitRoyaltyReport({
      sourceRow: row.sourceRow,
      contractId: row.contractId,
      format: row.format,
      publisherId: row.publisherId,
      asAdmin: role === "admin",
      salesQty,
    });
    return NextResponse.json({ ok: true, submittedAt });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Write failed";
    return NextResponse.json({ error: message }, { status: 502 });
  }
}

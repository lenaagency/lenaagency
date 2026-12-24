import { NextResponse } from "next/server";
import { auth } from "@/auth";
import { isRenewalChoice } from "@/lib/royalty-expiration";
import { isConfirmedRoyaltyPublisher } from "@/lib/royalty-confirmed-publishers";
import { filterRoyaltyRows, publisherWriteViolation } from "@/lib/royalty-report";
import {
  loadRoyaltySnapshot,
  royaltyReportConfigured,
  submitRoyaltyReport,
} from "@/lib/royalty-report-sheet";

const NUMBER_KEYS = new Set([
  "advance",
  "fxRate",
  "firstPrintRun",
  "retailPrice",
  "ebookNetReceipts",
  "prevStock",
  "printed2025",
  "destroyed2025",
  "salesQty",
  "totalSold",
  "currentStock",
  "royaltyAmount",
  "remainingAdvance",
  "paymentDue",
]);

function fieldValue(raw: unknown, key: string): string | number | null {
  if (raw == null || raw === "") return null;
  if (!NUMBER_KEYS.has(key)) return String(raw);
  const n = Number(String(raw).replace(/,/g, ""));
  return Number.isFinite(n) ? n : null;
}

/**
 * Save one contract. Publishers may send only the nine input fields.
 * Stock, earned royalty, and group excess are calculated here and again in Apps Script.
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
    year?: string;
    fields?: Record<string, unknown>;
  } | null;
  const year = String(body?.year || new Date().getFullYear());
  const sourceRow = String(body?.sourceRow || "").trim();
  const contractId = String(body?.contractId || "").trim();
  const format = String(body?.format || "").trim();
  const rawFields = body?.fields || {};
  if (role !== "admin") {
    const blocked = publisherWriteViolation(rawFields);
    if (blocked) {
      return NextResponse.json(
        { error: `publisher cannot edit ${blocked}` },
        { status: 403 }
      );
    }
  }

  const publisherId = session.user.org ?? "";
  if (role === "publisher" && !isConfirmedRoyaltyPublisher(publisherId)) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }
  const snapshot = await loadRoyaltySnapshot(false, year);
  const visible = filterRoyaltyRows(snapshot.contracts, role, publisherId);
  const row = visible.find(
    (item) =>
      (sourceRow && item.sourceRow === sourceRow) ||
      (contractId && format && item.contractId === contractId && item.format === format)
  );
  if (!row || !row.publisherId || !isConfirmedRoyaltyPublisher(row.publisherId)) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }

  if ("renewalIntent" in rawFields && !isRenewalChoice(rawFields.renewalIntent)) {
    return NextResponse.json(
      { error: "재계약 여부는 재계약 희망 또는 계약 종료만 고를 수 있습니다." },
      { status: 400 }
    );
  }

  const fields: Record<string, string | number | null> = {};
  for (const [key, value] of Object.entries(rawFields)) {
    fields[key] = fieldValue(value, key);
  }
  if ("renewalIntent" in fields) {
    fields.renewalIntent = String(fields.renewalIntent || "").trim();
  }
  try {
    const submittedAt = await submitRoyaltyReport({
      sourceRow: row.sourceRow,
      contractId: row.contractId,
      format: row.format,
      publisherId: row.publisherId,
      asAdmin: role === "admin",
      year,
      fields,
    });
    return NextResponse.json({ ok: true, submittedAt });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Write failed";
    return NextResponse.json({ error: message }, { status: 502 });
  }
}

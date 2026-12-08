import { NextResponse } from "next/server";
import * as XLSX from "xlsx";
import { auth } from "@/auth";
import {
  filterRoyaltyRows,
  searchRoyaltyRows,
  type RoyaltyReportRow,
} from "@/lib/royalty-report";
import { loadRoyaltySnapshot } from "@/lib/royalty-report-sheet";

function num(value: number | null): number | "" {
  return value == null ? "" : value;
}

function sheetRows(rows: RoyaltyReportRow[]) {
  return rows.map((row) => ({
    contract_id: row.contractId,
    publisher_id: row.publisherId,
    출판사명: row.publisherName,
    도서명: row.title,
    판형: row.format,
    advance_group_id: row.advanceGroupId,
    인세율: row.royaltyRate,
    판매부수: num(row.salesQty),
    "발생인세(KRW)": num(row.royaltyAmount),
    "잔여선인세(KRW)": num(row.remainingAdvance),
    "추가인세(KRW)": num(row.groupExtraRoyalty),
    웹입력상태: row.webStatus,
    웹입력일시: row.webSubmittedAt,
    비고: row.notes,
    source_row: row.sourceRow,
  }));
}

/** Excel of the same server-side filter and search the list is showing. */
export async function GET(req: Request) {
  const session = await auth();
  if (!session?.user?.email) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const role = session.user.role ?? "publisher";
  const publisherId = session.user.org ?? "";
  const q = new URL(req.url).searchParams.get("q") || "";

  const snapshot = await loadRoyaltySnapshot(false);
  const rows = searchRoyaltyRows(
    filterRoyaltyRows(snapshot.contracts, role, publisherId),
    q
  );
  const book = XLSX.utils.book_new();
  const sheet = XLSX.utils.json_to_sheet(sheetRows(rows));
  XLSX.utils.book_append_sheet(book, sheet, "contracts");
  const buffer = XLSX.write(book, { type: "buffer", bookType: "xlsx" }) as Buffer;
  const who = role === "admin" ? "all" : publisherId || "publisher";
  const filename = `lena-royalty-${who}.xlsx`;

  return new NextResponse(new Uint8Array(buffer), {
    status: 200,
    headers: {
      "Content-Type":
        "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Disposition": `attachment; filename="${filename}"`,
      "Cache-Control": "private, no-store",
    },
  });
}

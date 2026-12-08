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
    계약일: row.contractDate,
    도서명: row.title,
    출판사: row.publisherName,
    저작권사: row.rightsHolder,
    인세율: row.royaltyRate,
    선인세: num(row.advance),
    통화: row.currency,
    환율: num(row.fxRate),
    출간기한: row.pubDeadline,
    계약만료일: row.expiration,
    "Sell-off": row.sellOff,
    출간일: row.pubDate,
    초판부수: num(row.firstPrintRun),
    "정가(원)": num(row.listPrice),
    "전자책·오디오북 순수입(원)": num(row.netReceipts),
    전년도재고부수: num(row.prevStock),
    해당년도인쇄부수: num(row.printed),
    "해당년도증정및파기부수": num(row.destroyed),
    해당년도판매부수: num(row.salesQty),
    누적판매부수: num(row.totalSold),
    당기재고부수: num(row.stock),
    재고수정: row.stockOverridden,
    해당년도인세발생금액: num(row.royaltyAmount),
    선인세잔여금액: num(row.remainingAdvance),
    추가인세발생금액: num(row.groupExtraRoyalty),
    완료여부: row.webStatus,
    웹입력일시: row.webSubmittedAt,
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

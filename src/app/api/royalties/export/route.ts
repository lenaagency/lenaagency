import { NextResponse } from "next/server";
import * as XLSX from "xlsx";
import { auth } from "@/auth";
import { isConfirmedRoyaltyPublisher } from "@/lib/royalty-confirmed-publishers";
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
    재계약여부: row.renewalIntent,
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
    해당년도인세발생금액: num(row.royaltyAmount),
    선인세잔여금액: num(row.remainingAdvance),
    추가인세발생금액: num(row.groupExtraRoyalty),
    완료여부: row.webStatus,
    웹입력일시: row.webSubmittedAt,
  }));
}

function xlsxBuffer(rows: RoyaltyReportRow[], template: boolean): Buffer {
  const book = XLSX.utils.book_new();
  const sheet = template
    ? XLSX.utils.aoa_to_sheet(templateRows(rows))
    : XLSX.utils.json_to_sheet(sheetRows(rows));
  XLSX.utils.book_append_sheet(book, sheet, "royalty");
  return XLSX.write(book, { type: "buffer", bookType: "xlsx" }) as Buffer;
}

function templateRows(rows: RoyaltyReportRow[]): (string | number)[][] {
  const header = [
    "Contract Date", "Title", "Publisher", "Rights Holder", "Royalty Rate", "Advance",
    "Currency", "Publication Date", "First Print Run", "Retail Price",
    "Ebook/Audiobook Net Receipts", "Previous Year Stock", "Year Printed",
    "Year Destroyed/Giveaway", "Year Sales", "Cumulative Sales", "Current Stock",
    "Year Royalty", "Remaining Advance", "Excess Royalty",
  ];
  return [
    header,
    ...rows.map((row) => [
      row.contractDate, row.title, row.publisherName, row.rightsHolder, row.royaltyRate,
      num(row.advance), row.currency, row.pubDate, num(row.firstPrintRun), num(row.listPrice),
      num(row.netReceipts), num(row.prevStock), num(row.printed), num(row.destroyed),
      num(row.salesQty), num(row.totalSold), num(row.stock), num(row.royaltyAmount),
      num(row.remainingAdvance), num(row.groupExtraRoyalty),
    ]),
  ];
}

function fileResponse(bytes: Uint8Array, type: string, filename: string) {
  return new NextResponse(bytes as unknown as BodyInit, {
    status: 200,
    headers: {
      "Content-Type": type,
      "Content-Disposition": `attachment; filename="${filename}"`,
      "Cache-Control": "private, no-store",
    },
  });
}

/** CRC-32 and a stored (uncompressed) zip, enough for a handful of xlsx files. */
function zipStore(files: { name: string; data: Buffer }[]): Buffer {
  const crcTable = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    crcTable[n] = c >>> 0;
  }
  const crc32 = (buf: Buffer) => {
    let c = 0xffffffff;
    for (const b of buf) c = crcTable[(c ^ b) & 0xff] ^ (c >>> 8);
    return (c ^ 0xffffffff) >>> 0;
  };
  const parts: Buffer[] = [];
  const central: Buffer[] = [];
  let offset = 0;
  for (const file of files) {
    const name = Buffer.from(file.name);
    const crc = crc32(file.data);
    const local = Buffer.alloc(30);
    local.writeUInt32LE(0x04034b50, 0);
    local.writeUInt16LE(20, 4);
    local.writeUInt32LE(crc, 14);
    local.writeUInt32LE(file.data.length, 18);
    local.writeUInt32LE(file.data.length, 22);
    local.writeUInt16LE(name.length, 26);
    parts.push(local, name, file.data);
    const cen = Buffer.alloc(46);
    cen.writeUInt32LE(0x02014b50, 0);
    cen.writeUInt16LE(20, 4);
    cen.writeUInt16LE(20, 6);
    cen.writeUInt32LE(crc, 16);
    cen.writeUInt32LE(file.data.length, 20);
    cen.writeUInt32LE(file.data.length, 24);
    cen.writeUInt16LE(name.length, 28);
    cen.writeUInt32LE(offset, 42);
    central.push(cen, name);
    offset += local.length + name.length + file.data.length;
  }
  const centralBuf = Buffer.concat(central);
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0);
  end.writeUInt16LE(files.length, 8);
  end.writeUInt16LE(files.length, 10);
  end.writeUInt32LE(centralBuf.length, 12);
  end.writeUInt32LE(offset, 16);
  return Buffer.concat([...parts, centralBuf, end]);
}

/** Filtered-list Excel, or one approved rightsholder report, or a zip of all of them. */
export async function GET(req: Request) {
  const session = await auth();
  if (!session?.user?.email) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const role = session.user.role ?? "publisher";
  const publisherId = session.user.org ?? "";
  const params = new URL(req.url).searchParams;
  const q = params.get("q") || "";
  const year = params.get("year") || String(new Date().getFullYear());
  const holder = params.get("rightsholder") || "";
  const zip = params.get("zip") === "1";

  if (role === "publisher" && !isConfirmedRoyaltyPublisher(publisherId)) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }
  const snapshot = await loadRoyaltySnapshot(false, year);
  let rows = searchRoyaltyRows(filterRoyaltyRows(snapshot.contracts, role, publisherId), q);
  if (holder || zip) {
    if (role !== "admin") return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    rows = rows.filter((row) => row.webStatus === "승인");
  }
  if (zip) {
    const groups = new Map<string, RoyaltyReportRow[]>();
    for (const row of rows) {
      const key = row.rightsHolder || "unknown";
      groups.set(key, [...(groups.get(key) || []), row]);
    }
    const files = [...groups.entries()].map(([name, group]) => ({
      name: `${name.replace(/[^\w가-힣.-]+/g, "_")}.xlsx`,
      data: xlsxBuffer(group, true),
    }));
    return fileResponse(new Uint8Array(zipStore(files)), "application/zip", `lena-royalty-${year}.zip`);
  }
  if (holder) {
    rows = rows.filter((row) => row.rightsHolder === holder);
    const safe = holder.replace(/[^\w가-힣.-]+/g, "_");
    return fileResponse(
      new Uint8Array(xlsxBuffer(rows, true)),
      "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      `lena-royalty-${safe}.xlsx`
    );
  }
  const who = role === "admin" ? "all" : publisherId || "publisher";
  return fileResponse(
    new Uint8Array(xlsxBuffer(rows, false)),
    "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    `lena-royalty-${who}.xlsx`
  );
}

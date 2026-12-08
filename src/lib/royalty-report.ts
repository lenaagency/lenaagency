/** One contracts-tab row from LENA 인세보고. */
export type RoyaltyReportRow = {
  contractId: string;
  publisherId: string;
  publisherName: string;
  title: string;
  format: string;
  advanceGroupId: string;
  advance: number | null;
  currency: string;
  fxRate: number | null;
  royaltyRate: string;
  listPrice: number | null;
  period: string;
  prevStock: number | null;
  printed: number | null;
  destroyed: number | null;
  salesQty: number | null;
  totalSold: number | null;
  stock: number | null;
  netReceipts: number | null;
  royaltyAmount: number | null;
  remainingAdvance: number | null;
  /** Sheet value. Display uses groupExtraRoyalty for the shared pool. */
  sheetExtraRoyalty: number | null;
  webStatus: string;
  webSubmittedAt: string;
  notes: string;
  sourceRow: string;
  /** max(0, group earned sum − first row's remaining advance). First row of the group only. */
  groupExtraRoyalty: number | null;
  /** First row of the group has a blank remaining advance. */
  groupBalanceMissing: boolean;
  advanceWarning: boolean;
};

export type RoyaltyPublisherAccount = {
  publisherId: string;
  name: string;
  loginId: string;
  active: string;
  note: string;
  contractCount: string;
};

export type RoyaltyIssue = {
  issueId: string;
  severity: string;
  type: string;
  sourceRow: string;
  contractId: string;
  publisherName: string;
  problem: string;
  action: string;
  status: string;
  closedAt: string;
};

export type RoyaltySnapshot = {
  publishers: RoyaltyPublisherAccount[];
  contracts: RoyaltyReportRow[];
  issues: RoyaltyIssue[];
  syncedAt: string | null;
};

const ADVANCE_WARNING = "선인세 관계 확인필요";

export function parseSheetNumber(raw: unknown): number | null {
  if (raw == null) return null;
  const text = String(raw).trim().replace(/,/g, "").replace(/\.$/, "");
  if (!text || text === "-" || text === "확인필요") return null;
  const n = Number(text);
  return Number.isFinite(n) ? n : null;
}

function cell(row: Record<string, unknown>, key: string): string {
  const value = row[key];
  return value == null ? "" : String(value).trim();
}

export function contractFromSheet(row: Record<string, unknown>): RoyaltyReportRow | null {
  const contractId = cell(row, "contract_id");
  const publisherId = cell(row, "publisher_id");
  const title = cell(row, "도서명");
  if (!contractId && !title) return null;
  const notes = cell(row, "비고");
  return {
    contractId,
    publisherId,
    publisherName: cell(row, "출판사명"),
    title,
    format: cell(row, "판형"),
    advanceGroupId: cell(row, "advance_group_id"),
    advance: parseSheetNumber(row["선인세(계약통화)"]),
    currency: cell(row, "통화"),
    fxRate: parseSheetNumber(row["환율"]),
    royaltyRate: cell(row, "인세율"),
    listPrice: parseSheetNumber(row["정가/기준가(KRW)"]),
    period: cell(row, "정산기간"),
    prevStock: parseSheetNumber(row["전년도 재고부수"]),
    printed: parseSheetNumber(row["인쇄부수"]),
    destroyed: parseSheetNumber(row["증정·파기부수"]),
    salesQty: parseSheetNumber(row["판매부수"]),
    totalSold: parseSheetNumber(row["누적 판매부수"]),
    stock: parseSheetNumber(row["당기 재고부수"]),
    netReceipts: parseSheetNumber(row["전자/오디오 순수입(KRW)"]),
    royaltyAmount: parseSheetNumber(row["발생인세(KRW)"]),
    remainingAdvance: parseSheetNumber(row["잔여선인세(KRW)"]),
    sheetExtraRoyalty: parseSheetNumber(row["추가인세(KRW)"]),
    webStatus: cell(row, "웹입력상태"),
    webSubmittedAt: cell(row, "웹입력일시"),
    notes,
    sourceRow: cell(row, "source_row"),
    groupExtraRoyalty: null,
    groupBalanceMissing: false,
    advanceWarning: notes.includes(ADVANCE_WARNING),
  };
}

/**
 * Same advance_group_id shares one remaining advance (the group's first row).
 * 추가인세 = max(0, sum of 발생인세 − that remaining advance).
 * A different group id is a separate pool.
 */
export function applyGroupExtraRoyalty(rows: RoyaltyReportRow[]): RoyaltyReportRow[] {
  const groups = new Map<string, RoyaltyReportRow[]>();
  for (const row of rows) {
    const key = row.advanceGroupId || `row:${row.sourceRow}:${row.contractId}:${row.format}`;
    const list = groups.get(key) || [];
    list.push(row);
    groups.set(key, list);
  }
  const extraByKey = new Map<string, { extra: number | null; missing: boolean }>();
  for (const [key, list] of groups) {
    const earned = list.reduce((sum, row) => sum + (row.royaltyAmount ?? 0), 0);
    const remaining = list[0]?.remainingAdvance;
    if (remaining == null) {
      extraByKey.set(key, { extra: null, missing: true });
    } else {
      extraByKey.set(key, {
        extra: Math.max(0, Math.round(earned - remaining)),
        missing: false,
      });
    }
  }
  return rows.map((row) => {
    const key = row.advanceGroupId || `row:${row.sourceRow}:${row.contractId}:${row.format}`;
    const group = groups.get(key) || [];
    const calc = extraByKey.get(key);
    const first = group[0] === row;
    return {
      ...row,
      groupExtraRoyalty: first ? (calc?.extra ?? null) : null,
      groupBalanceMissing: first ? Boolean(calc?.missing) : false,
    };
  });
}

/** Publisher sessions only receive their publisher_id. Missing id matches nothing. */
export function filterRoyaltyRows(
  rows: RoyaltyReportRow[],
  role: string | undefined,
  publisherId: string | undefined
): RoyaltyReportRow[] {
  if (role === "admin") return rows;
  const id = (publisherId || "").trim();
  if (role !== "publisher" || !id) return [];
  return rows.filter((row) => row.publisherId === id);
}

export function searchRoyaltyRows(rows: RoyaltyReportRow[], query: string): RoyaltyReportRow[] {
  const q = query.trim().toLowerCase();
  if (!q) return rows;
  return rows.filter((row) => {
    const hay = [
      row.contractId,
      row.publisherName,
      row.title,
      row.format,
      row.advanceGroupId,
      row.webStatus,
      row.notes,
      row.royaltyRate,
    ]
      .join("\n")
      .toLowerCase();
    return hay.includes(q);
  });
}

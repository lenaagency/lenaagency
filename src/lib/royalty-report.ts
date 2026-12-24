import {
  applyAutoCalculations,
  baselinePrevCumulative,
} from "@/lib/royalty-calc";
import {
  expirationWatch,
  expirationWatchLabel,
  renewalChoiceLabel,
} from "@/lib/royalty-expiration";
import { confirmedRoyaltyRows, isConfirmedRoyaltyPublisher } from "@/lib/royalty-confirmed-publishers";
import type { RoyaltyEditableFields } from "@/lib/royalty-types";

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
  contractDate: string;
  rightsHolder: string;
  country: string;
  pubDeadline: string;
  expiration: string;
  /** Publisher answer for titles ending on or before 2027-12-31. */
  renewalIntent: string;
  sellOff: string;
  pubDate: string;
  firstPrintRun: number | null;
  salesQty: number | null;
  totalSold: number | null;
  stock: number | null;
  /** "수정" when 당기 재고부수 was saved over the formula. */
  stockOverridden: string;
  netReceipts: number | null;
  royaltyAmount: number | null;
  remainingAdvance: number | null;
  /** Sheet value. Display uses groupExtraRoyalty for the shared pool. */
  sheetExtraRoyalty: number | null;
  year: string;
  sourceTab: string;
  webStatus: string;
  webSubmittedAt: string;
  notes: string;
  sourceRow: string;
  /** max(0, group earned sum − first row's remaining advance). First row of the group only. */
  groupExtraRoyalty: number | null;
  /** First row of the group has a blank remaining advance. */
  groupBalanceMissing: boolean;
  advanceWarning: boolean;
  flags?: string[];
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
  year: string;
  reminder: string;
};

const ADVANCE_WARNING = "선인세 관계 확인필요";

/** Same labels as the royalty form before the 인세보고 sheet rewrite. */
export const REPORT_FIELDS: {
  key: string;
  en: string;
  ko: string;
  kind: "text" | "number";
}[] = [
  { key: "contractDate", en: "Agreement date", ko: "계약일", kind: "text" },
  { key: "rightsHolder", en: "Rights holder", ko: "저작권사", kind: "text" },
  { key: "country", en: "Country", ko: "국가", kind: "text" },
  { key: "publisherName", en: "Publisher", ko: "출판사", kind: "text" },
  { key: "royaltyRate", en: "Royalty rate", ko: "인세율", kind: "text" },
  { key: "advance", en: "Advance", ko: "선인세", kind: "number" },
  { key: "currency", en: "Currency", ko: "통화", kind: "text" },
  { key: "fxRate", en: "FX rate", ko: "환율", kind: "number" },
  { key: "pubDeadline", en: "Publication deadline", ko: "출간기한", kind: "text" },
  { key: "expiration", en: "Expiration date", ko: "계약만료일", kind: "text" },
  { key: "sellOff", en: "Sell-off", ko: "Sell-off", kind: "text" },
  { key: "pubDate", en: "Publication date", ko: "출간일", kind: "text" },
  { key: "firstPrintRun", en: "First print-run", ko: "초판부수", kind: "number" },
  { key: "listPrice", en: "Retail price (KRW)", ko: "정가 (원)", kind: "number" },
  { key: "netReceipts", en: "Ebook/audiobook net receipts (KRW)", ko: "전자책·오디오북 순수입 (원)", kind: "number" },
  { key: "prevStock", en: "Previous year stock", ko: "전년도 재고부수", kind: "number" },
  { key: "printed", en: "Year printed copies", ko: "해당년도 인쇄부수", kind: "number" },
  { key: "destroyed", en: "Year destroyed/giveaway", ko: "해당년도 증정 및 파기부수", kind: "number" },
  { key: "salesQty", en: "Year sales copies", ko: "해당년도 판매부수", kind: "number" },
  { key: "totalSold", en: "Cumulative sales (auto)", ko: "누적 판매부수 (자동)", kind: "number" },
  { key: "stock", en: "Current stock (auto)", ko: "당기 재고부수 (자동)", kind: "number" },
  { key: "royaltyAmount", en: "Year royalties KRW (auto)", ko: "해당년도 인세 발생금액 (자동)", kind: "number" },
  { key: "remainingAdvance", en: "Remaining advance (KRW)", ko: "선인세 잔여금액", kind: "number" },
  { key: "groupExtraRoyalty", en: "Additional royalty due (auto)", ko: "추가 인세 발생금액 (자동)", kind: "number" },
];

/** Sheet keys a publisher may write. Anything else is rejected. */
export const PUBLISHER_WRITE_KEYS = [
  "pubDate",
  "firstPrintRun",
  "retailPrice",
  "ebookNetReceipts",
  "printed2025",
  "destroyed2025",
  "salesQty",
  "totalSold",
  "renewalIntent",
] as const;

const PUBLISHER_WRITE = new Set<string>(PUBLISHER_WRITE_KEYS);

export function publisherWriteViolation(fields: Record<string, unknown>): string | null {
  for (const key of Object.keys(fields)) {
    if (!PUBLISHER_WRITE.has(key)) return key;
  }
  return null;
}

/** 당기 재고 = 전년도 재고 + 당해 인쇄 − 증정·파기 − 당해 판매 */
export function formulaCurrentStock(row: Pick<
  RoyaltyReportRow,
  "format" | "prevStock" | "printed" | "destroyed" | "salesQty"
>): number | null {
  const hasAny =
    row.prevStock != null ||
    row.printed != null ||
    row.destroyed != null ||
    row.salesQty != null;
  if (!hasAny) return null;
  if (
    /전자|오디오|ebook|audio/i.test(row.format) &&
    row.prevStock == null &&
    row.printed == null &&
    row.destroyed == null
  ) {
    return null;
  }
  const n = (v: number | null) => (v == null ? 0 : v);
  return n(row.prevStock) + n(row.printed) - n(row.destroyed) - n(row.salesQty);
}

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
    contractDate: cell(row, "계약일"),
    rightsHolder: cell(row, "저작권사"),
    country: cell(row, "국가"),
    pubDeadline: cell(row, "출간기한"),
    expiration: cell(row, "계약만료일"),
    renewalIntent: cell(row, "재계약여부"),
    sellOff: cell(row, "Sell-off"),
    pubDate: cell(row, "출간일"),
    firstPrintRun: parseSheetNumber(row["초판부수"]),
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
    stockOverridden: cell(row, "당기 재고부수_수정"),
    netReceipts: parseSheetNumber(row["전자/오디오 순수입(KRW)"]),
    royaltyAmount: parseSheetNumber(row["발생인세(KRW)"]),
    remainingAdvance: parseSheetNumber(row["잔여선인세(KRW)"]),
    sheetExtraRoyalty: parseSheetNumber(row["추가인세(KRW)"]),
    year: cell(row, "year"),
    sourceTab: cell(row, "source_tab"),
    webStatus: cell(row, "상태") || cell(row, "웹입력상태"),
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

/**
 * Only owner-confirmed publishers are visible.
 * Publisher sessions then receive their publisher_id. Missing id matches nothing.
 */
export function filterRoyaltyRows(
  rows: RoyaltyReportRow[],
  role: string | undefined,
  publisherId: string | undefined
): RoyaltyReportRow[] {
  const visible = confirmedRoyaltyRows(rows);
  if (role === "admin") return visible;
  const id = (publisherId || "").trim();
  if (role !== "publisher" || !id || !isConfirmedRoyaltyPublisher(id)) return [];
  return visible.filter((row) => row.publisherId === id);
}

export function rowFlags(row: RoyaltyReportRow): string[] {
  const flags: string[] = [];
  const stock = formulaCurrentStock(row);
  if (stock != null && stock < 0) flags.push("재고 음수");
  if (row.salesQty != null && row.printed != null && row.salesQty > row.printed) {
    flags.push("판매부수 > 인쇄부수");
  }
  if (!row.royaltyRate && row.sourceTab === "rights") flags.push("인세율 없음");
  if (!row.webStatus || row.webStatus === "미입력") flags.push("미입력");
  return flags;
}

export type RoyaltyProgress = {
  key: string;
  total: number;
  missing: number;
  submitted: number;
  approved: number;
};

export function progressBy(rows: RoyaltyReportRow[], pick: (row: RoyaltyReportRow) => string): RoyaltyProgress[] {
  const map = new Map<string, RoyaltyProgress>();
  for (const row of rows) {
    const key = pick(row) || "—";
    const item = map.get(key) || { key, total: 0, missing: 0, submitted: 0, approved: 0 };
    item.total += 1;
    if (row.webStatus === "승인") item.approved += 1;
    else if (row.webStatus === "입력완료") item.submitted += 1;
    else item.missing += 1;
    map.set(key, item);
  }
  return Array.from(map.values()).sort((a, b) => b.missing - a.missing || a.key.localeCompare(b.key));
}

export function searchRoyaltyRows(rows: RoyaltyReportRow[], query: string): RoyaltyReportRow[] {
  const q = query.trim().toLowerCase();
  if (!q) return rows;
  return rows.filter((row) => {
    const watch = expirationWatch(row.expiration);
    const hay = [
      row.contractId,
      row.publisherName,
      row.rightsHolder,
      row.title,
      row.format,
      row.advanceGroupId,
      row.webStatus,
      row.notes,
      row.royaltyRate,
      row.expiration,
      row.renewalIntent,
      watch ? expirationWatchLabel(watch, "ko") : "",
      watch ? renewalChoiceLabel(row.renewalIntent, "ko") : "",
    ]
      .join("\n")
      .toLowerCase();
    return hay.includes(q);
  });
}

export type EditionKind = "single" | "set";

/** Title or format marks a box set. Everything else is a single title. */
const SET_EDITION = /box\s*set|boxed\s*set|boxset|gift\s*set|세트|셋트|전집/i;

export function editionKind(row: { title?: string; format?: string }): EditionKind {
  const hay = `${row.title || ""} ${row.format || ""}`;
  return SET_EDITION.test(hay) ? "set" : "single";
}

export type ReportStatusKind = "missing" | "submitted" | "approved";

export function reportStatusKind(status: string | null | undefined): ReportStatusKind {
  if (status === "승인") return "approved";
  if (status === "입력완료") return "submitted";
  return "missing";
}

export type LiveSettlement = {
  prevStock: number | null;
  printed: number | null;
  destroyed: number | null;
  salesQty: number | null;
  totalSold: number | null;
  stock: number | null;
  royaltyAmount: number | null;
  /** Master AG: remaining advance before this report. */
  remainingAdvance: number | null;
  /** max(0, AG − this year's royalty). */
  settledRemaining: number | null;
  /** max(0, this year's royalty − AG). */
  extraRoyalty: number | null;
};

function draftNumber(draft: Record<string, string>, key: string): number | null {
  const text = (draft[key] ?? "").trim().replace(/,/g, "");
  if (!text) return null;
  const n = Number(text);
  return Number.isFinite(n) ? n : null;
}

/**
 * Recalculate stock, royalty, remaining advance, and extra royalty
 * from the figures currently typed in the report form.
 * Cumulative baseline stays locked to the row loaded from the sheet.
 */
export function liveSettlement(
  row: Pick<
    RoyaltyReportRow,
    | "title"
    | "format"
    | "royaltyRate"
    | "listPrice"
    | "netReceipts"
    | "prevStock"
    | "printed"
    | "destroyed"
    | "salesQty"
    | "totalSold"
    | "remainingAdvance"
  >,
  draft: Record<string, string>
): LiveSettlement {
  const fields: RoyaltyEditableFields = {
    title: `${row.title} ${row.format}`,
    royaltyRate: (draft.royaltyRate || row.royaltyRate || "").trim(),
    retailPrice: draftNumber(draft, "listPrice") ?? row.listPrice,
    ebookNetReceipts: draftNumber(draft, "netReceipts") ?? row.netReceipts,
    prevStock: draftNumber(draft, "prevStock") ?? row.prevStock,
    printed2025: draftNumber(draft, "printed"),
    destroyed2025: draftNumber(draft, "destroyed"),
    salesQty: draftNumber(draft, "salesQty"),
    prevCumulativeBase: baselinePrevCumulative(row.totalSold, row.salesQty),
    remainingAdvance: draftNumber(draft, "remainingAdvance") ?? row.remainingAdvance,
  };
  const calc = applyAutoCalculations(fields);
  const remaining = fields.remainingAdvance ?? null;
  const royalty = calc.royaltyAmount ?? null;
  return {
    prevStock: fields.prevStock ?? null,
    printed: fields.printed2025 ?? null,
    destroyed: fields.destroyed2025 ?? null,
    salesQty: fields.salesQty ?? null,
    totalSold: calc.totalSold ?? null,
    stock: calc.currentStock ?? null,
    royaltyAmount: royalty,
    remainingAdvance: remaining,
    settledRemaining:
      remaining == null ? null : royalty == null ? remaining : Math.max(0, remaining - royalty),
    extraRoyalty:
      remaining == null || royalty == null ? null : Math.max(0, royalty - remaining),
  };
}

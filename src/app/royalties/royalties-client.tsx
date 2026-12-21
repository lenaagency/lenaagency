"use client";

import { FormEvent, Fragment, useEffect, useMemo, useState } from "react";
import { signOut, useSession } from "next-auth/react";
import Link from "@/components/LocaleLink";
import { useLang } from "@/context/LangContext";
import { formatRoyaltyBreakdown } from "@/lib/royalty-calc";
import {
  PUBLISHER_WRITE_KEYS,
  REPORT_FIELDS,
  editionKind,
  formulaCurrentStock,
  liveSettlement,
  reportStatusKind,
  type RoyaltyIssue,
  type RoyaltyPublisherAccount,
  type RoyaltyReportRow,
} from "@/lib/royalty-report";

type Tab = "contracts" | "issues" | "accounts";

export type ApiResponse = {
  contracts: RoyaltyReportRow[];
  issues: RoyaltyIssue[];
  publishers: RoyaltyPublisherAccount[];
  source: string;
  error?: string | null;
  syncedAt?: string | null;
  writeEnabled?: boolean;
  canEdit?: boolean;
  user: { email: string; name?: string | null; role: string; org: string };
  count: number;
  year?: string;
  reminder?: string;
  publishersProgress?: { key: string; total: number; missing: number; submitted: number; approved: number }[];
  rightsholdersProgress?: { key: string; total: number; missing: number; submitted: number; approved: number }[];
};

function money(value: number | null): string {
  if (value == null) return "—";
  return value.toLocaleString("ko-KR");
}

function listTitle(row: RoyaltyReportRow): string {
  const match = row.title.match(/\[([^\]]+)\]\s*$/);
  return match ? match[1] : row.title;
}

function statusText(
  status: string | null | undefined,
  t: (en: string, ko: string) => string
): string {
  const kind = reportStatusKind(status);
  if (kind === "approved") return t("Approved", "승인");
  if (kind === "submitted") return t("Submitted", "입력완료");
  return t("Not entered", "미입력");
}

function copies(value: number | null): string {
  if (value == null) return "—";
  return value.toLocaleString("ko-KR");
}

function PublisherReport({
  t,
  data,
  error,
  query,
  setQuery,
  filtered,
  year,
  editing,
  draft,
  setDraft,
  openEditor,
  closeEditor,
  saveRow,
  saving,
  load,
  readOnly,
  loading,
  notice,
}: {
  t: (en: string, ko: string) => string;
  data: ApiResponse | null;
  error: string;
  query: string;
  setQuery: (value: string) => void;
  filtered: RoyaltyReportRow[];
  year: string;
  editing: string | null;
  draft: Record<string, string>;
  setDraft: (value: Record<string, string>) => void;
  openEditor: (row: RoyaltyReportRow) => void;
  closeEditor: () => void;
  saveRow: (row: RoyaltyReportRow) => void;
  saving: string;
  load: (fresh?: boolean) => Promise<void>;
  readOnly?: boolean;
  loading?: boolean;
  notice?: string;
}) {
  const { lang } = useLang();
  const canEdit = !readOnly;
  const [kind, setKind] = useState<"all" | "single" | "set">("all");
  const editingRow = filtered.find(
    (row) => (row.sourceRow || `${row.contractId}-${row.format}`) === editing
  );
  const counts = useMemo(() => {
    let single = 0;
    let set = 0;
    let missing = 0;
    let submitted = 0;
    let approved = 0;
    for (const row of filtered) {
      if (editionKind(row) === "set") set += 1;
      else single += 1;
      const status = reportStatusKind(row.webStatus);
      if (status === "approved") approved += 1;
      else if (status === "submitted") submitted += 1;
      else missing += 1;
    }
    return { single, set, missing, submitted, approved, total: filtered.length };
  }, [filtered]);
  const visible = filtered.filter((row) => kind === "all" || editionKind(row) === kind);
  const live = editingRow ? liveSettlement(editingRow, draft) : null;
  const breakdown =
    editingRow && live
      ? formatRoyaltyBreakdown(
          {
            title: `${editingRow.title} ${editingRow.format}`,
            royaltyRate: draft.royaltyRate || editingRow.royaltyRate,
            retailPrice: draft.listPrice
              ? Number(String(draft.listPrice).replace(/,/g, ""))
              : editingRow.listPrice,
            ebookNetReceipts: draft.netReceipts
              ? Number(String(draft.netReceipts).replace(/,/g, ""))
              : editingRow.netReceipts,
            salesQty: live.salesQty,
            prevCumulativeBase:
              editingRow.totalSold == null && editingRow.salesQty == null
                ? 0
                : Math.max(0, (editingRow.totalSold ?? 0) - (editingRow.salesQty ?? 0)),
          },
          lang === "ko" ? "ko" : "en"
        )
      : null;
  const progress = counts.total
    ? Math.round(((counts.submitted + counts.approved) / counts.total) * 100)
    : 0;

  return (
    <section className="section">
      <div className="container">
        <div className="section-head royalty-head">
          <div>
            <h2>{t(`${year} royalty report`, `${year}년 인세보고`)}</h2>
            <p>
              {t(
                "Single titles and box sets are listed separately. Open a row, enter print, giveaway/destroy, and sales, then submit once.",
                "단권과 세트를 나눠 보여 드립니다. 행을 누른 뒤 인쇄·증정/파기·판매부수를 입력하고 한 번에 제출하세요."
              )}
            </p>
          </div>
          <div className="royalty-user-bar">
            <div className="royalty-user-meta">
              <strong>{data?.user.name || data?.user.email}</strong>
              <span>{t(`Publisher · ${data?.user.name || "—"}`, `출판사 · ${data?.user.name || "—"}`)}</span>
            </div>
            <button type="button" className="btn btn-ghost" onClick={() => signOut({ callbackUrl: "/" })}>
              {t("Sign out", "로그아웃")}
            </button>
          </div>
        </div>

        <div className="royalty-summary" aria-label={t("Report summary", "인세보고 요약")}>
          <div className="royalty-summary-card">
            <span>{t("All", "전체")}</span>
            <strong>{data ? counts.total : "—"}</strong>
          </div>
          <div className="royalty-summary-card">
            <span>{t("Single", "단권")}</span>
            <strong>{data ? counts.single : "—"}</strong>
          </div>
          <div className="royalty-summary-card">
            <span>{t("Box set", "세트")}</span>
            <strong>{data ? counts.set : "—"}</strong>
          </div>
          <div className="royalty-summary-card">
            <span>{t("Not entered", "미입력")}</span>
            <strong>{data ? counts.missing : "—"}</strong>
          </div>
          <div className="royalty-summary-card">
            <span>{t("Submitted", "입력완료")}</span>
            <strong>{data ? counts.submitted : "—"}</strong>
          </div>
          <div className="royalty-summary-card">
            <span>{t("Approved", "승인")}</span>
            <strong>{data ? counts.approved : "—"}</strong>
          </div>
        </div>
        <div className="royalty-progress" aria-hidden="true">
          <span style={{ width: `${progress}%` }} />
        </div>
        <p className="royalty-progress-label">
          {t(
            `Submitted ${counts.submitted + counts.approved} of ${counts.total} · Approved ${counts.approved}`,
            `입력 진행 ${counts.submitted + counts.approved} / ${counts.total} · 승인 ${counts.approved}`
          )}
        </p>

        <div className="royalty-toolbar">
          <div className="royalty-filters" role="group" aria-label={t("Edition filter", "판형 필터")}>
            {(
              [
                ["all", t("All", "전체")],
                ["single", t("Single", "단권")],
                ["set", t("Box set", "세트")],
              ] as const
            ).map(([id, label]) => (
              <button
                key={id}
                type="button"
                className={kind === id ? "btn btn-primary" : "btn btn-secondary"}
                aria-pressed={kind === id}
                onClick={() => setKind(id)}
              >
                {label}
              </button>
            ))}
          </div>
          <input
            className="royalty-search"
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={t("Search title or rights holder…", "도서명, 저작권사 검색…")}
            aria-label={t("Search", "검색")}
          />
          <button type="button" className="btn btn-secondary" onClick={() => load(true)}>
            {t("Refresh", "새로고침")}
          </button>
          <a
            className="btn btn-primary"
            href={`/api/royalties/export?year=${encodeURIComponent(year)}&q=${encodeURIComponent(query)}`}
          >
            {t("Download Excel", "엑셀 다운로드")}
          </a>
        </div>

        {notice ? (
          <p className="royalty-save-ok" role="status">
            {notice}
          </p>
        ) : null}

        {loading && !data ? (
          <p className="royalty-muted">{t("Loading…", "불러오는 중…")}</p>
        ) : data?.source === "google_sheets" && !error ? (
          <p className="royalty-source-ok">
            {t("Submitted figures are saved for LENA to review.", "제출한 수치는 레나가 확인할 수 있도록 저장됩니다.")}
          </p>
        ) : (
          <p className="royalty-banner">
            {error || t("No contract data loaded.", "계약 데이터가 없습니다.")}
          </p>
        )}
        {error && data?.source === "google_sheets" ? (
          <p className="royalty-banner" role="alert">
            {error}
          </p>
        ) : null}

        <div className="royalty-table-wrap">
          <table className="royalty-table royalty-table-list royalty-table-publisher">
            <colgroup>
              <col className="col-title" />
              <col className="col-rate" />
              <col className="col-stock" />
              <col className="col-advance" />
              <col className="col-status" />
              <col className="col-action" />
            </colgroup>
            <thead>
              <tr>
                <th>{t("Title", "도서")}</th>
                <th>{t("Royalty rate", "인세율")}</th>
                <th>{t("Previous stock", "전년도 재고")}</th>
                <th>{t("Advance left", "선인세 잔여")}</th>
                <th>{t("Status", "제출 상태")}</th>
                <th>{t("Enter report", "인세입력")}</th>
              </tr>
            </thead>
            <tbody>
              {loading && visible.length === 0 ? (
                <tr>
                  <td colSpan={6} className="royalty-empty">
                    {t("Loading…", "불러오는 중…")}
                  </td>
                </tr>
              ) : visible.length === 0 ? (
                <tr>
                  <td colSpan={6} className="royalty-empty">
                    {t("No contracts found for your account.", "계정에 연결된 계약이 없습니다.")}
                  </td>
                </tr>
              ) : (
                visible.map((row) => {
                  const main = listTitle(row);
                  const edition = editionKind(row);
                  const status = reportStatusKind(row.webStatus);
                  return (
                    <tr
                      key={row.sourceRow || row.contractId}
                      className="royalty-row-click"
                      onClick={() => openEditor(row)}
                    >
                      <td className="cell-title">
                        <div className="royalty-title-cell">
                          <span className={`royalty-kind-badge ${edition === "set" ? "is-set" : "is-single"}`}>
                            {edition === "set" ? t("Box set", "세트") : t("Single", "단권")}
                          </span>
                          <strong title={row.title}>{main}</strong>
                          {main !== row.title ? (
                            <span className="royalty-sub" title={row.title}>
                              {row.title.replace(/\s*\[[^\]]+\]\s*$/, "")}
                            </span>
                          ) : null}
                          {row.rightsHolder ? (
                            <span className="royalty-sub">{row.rightsHolder}</span>
                          ) : null}
                        </div>
                      </td>
                      <td className="cell-rate" data-label={t("Royalty rate", "인세율")}>
                        <div className="cell-clamp" title={row.royaltyRate}>{row.royaltyRate || "—"}</div>
                      </td>
                      <td className="royalty-nowrap cell-stock" data-label={t("Previous stock", "전년도 재고")}>{copies(row.prevStock)}</td>
                      <td className="royalty-nowrap cell-advance" data-label={t("Advance left", "선인세 잔여")}>{money(row.remainingAdvance)}</td>
                      <td className="cell-status" data-label={t("Status", "제출 상태")}>
                        <span className={`royalty-status-badge is-${status}`}>
                          {statusText(row.webStatus, t)}
                        </span>
                      </td>
                      <td className="cell-action">
                        <button
                          type="button"
                          className={`btn royalty-edit-btn ${canEdit ? "btn-primary" : "btn-secondary"}`}
                          onClick={(event) => {
                            event.stopPropagation();
                            openEditor(row);
                          }}
                        >
                          {canEdit ? t("Enter", "인세입력") : t("View", "보기")}
                        </button>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        <p className="form-note" style={{ marginTop: 20 }}>
          {t(
            "Previous-year stock and the remaining advance come from the contract sheet. Submit marks the title as entered. ",
            "전년도 재고와 선인세 잔여는 계약 시트 기준입니다. 제출하면 입력완료로 표시됩니다. "
          )}
          <Link href="/contact">{t("Contact LENA", "레나 문의")}</Link>
        </p>
      </div>

      {editingRow && live ? (
        <div
          className="royalty-modal-backdrop"
          role="presentation"
          onClick={(e) => {
            if (e.target === e.currentTarget) closeEditor();
          }}
        >
          <div className="royalty-modal" role="dialog" aria-modal="true" aria-labelledby="royalty-edit-title">
            <div className="royalty-modal-head">
              <div id="royalty-edit-title" className="royalty-title-head-block royalty-title-head-in-modal">
                <span className={`royalty-kind-badge ${editionKind(editingRow) === "set" ? "is-set" : "is-single"}`}>
                  {editionKind(editingRow) === "set" ? t("Box set", "세트") : t("Single", "단권")}
                </span>
                <div className="royalty-title-head-value">{listTitle(editingRow)}</div>
                {listTitle(editingRow) !== editingRow.title.replace(/\s*\[[^\]]+\]\s*$/, "").trim() ? (
                  <div className="royalty-title-head-value is-original">
                    {editingRow.title.replace(/\s*\[[^\]]+\]\s*$/, "").trim()}
                  </div>
                ) : null}
              </div>
              <button type="button" className="btn btn-ghost royalty-modal-close" onClick={closeEditor}>
                {t("Close", "닫기")}
              </button>
            </div>

            <div className="royalty-modal-status">
              <span className={`royalty-status-badge is-${reportStatusKind(editingRow.webStatus)}`}>
                {statusText(editingRow.webStatus, t)}
              </span>
              {canEdit ? (
                <span className="royalty-muted">
                  {t("Submitting marks this title as entered.", "제출하면 입력완료로 바뀝니다.")}
                </span>
              ) : (
                <span className="royalty-muted">
                  {t("Read-only preview of this publisher.", "출판사 화면 미리보기 (조회 전용)")}
                </span>
              )}
            </div>

            <div className="royalty-keyfacts">
              <div>
                <span>{t("Royalty rate", "인세율")}</span>
                <strong>{editingRow.royaltyRate || "—"}</strong>
              </div>
              <div>
                <span>{t("Previous stock (Z)", "전년도 재고 (Z)")}</span>
                <strong>{copies(editingRow.prevStock)}</strong>
              </div>
              <div>
                <span>{t("Advance left (AG)", "선인세 잔여 (AG)")}</span>
                <strong>{money(editingRow.remainingAdvance)}</strong>
              </div>
              <div>
                <span>{t("Retail price", "정가")}</span>
                <strong>{money(editingRow.listPrice)}</strong>
              </div>
            </div>

            {canEdit ? (
              <div className="royalty-field-legend">
                <span className="royalty-legend-member">{t("Enter these three", "이 세 칸만 입력")}</span>
                <span className="royalty-legend-auto">{t("Calculated as you type", "입력하면 바로 계산")}</span>
              </div>
            ) : null}

            <div className="royalty-entry-grid">
              {(
                [
                  ["printed", t("Year printed copies", "해당년도 인쇄부수")],
                  ["destroyed", t("Giveaway / destroyed", "증정·파기부수")],
                  ["salesQty", t("Year sales copies", "해당년도 판매부수")],
                ] as const
              ).map(([key, label]) => (
                <div className="form-row royalty-field-member" key={key}>
                  <label htmlFor={`pub-${key}`}>
                    {label}
                    {canEdit ? <span className="royalty-field-tag member-tag">{t("input", "입력")}</span> : null}
                  </label>
                  <input
                    id={`pub-${key}`}
                    type="number"
                    inputMode="decimal"
                    value={draft[key] ?? ""}
                    readOnly={!canEdit}
                    tabIndex={!canEdit ? -1 : undefined}
                    placeholder="0"
                    onWheel={(e) => e.currentTarget.blur()}
                    onChange={(e) => setDraft({ ...draft, [key]: e.target.value })}
                  />
                </div>
              ))}
            </div>
            {canEdit ? (
              <p className="royalty-calc-hint" style={{ marginTop: 8 }}>
                {t("If there were none, enter 0.", "없으면 0을 입력하세요.")}
              </p>
            ) : null}

            <div className="royalty-live" aria-live="polite">
              <div>
                <span>{t("Current stock", "당기 재고")}</span>
                <strong>{copies(live.stock)}</strong>
              </div>
              <div>
                <span>{t("Royalty earned", "발생인세")}</span>
                <strong>{money(live.royaltyAmount)}</strong>
              </div>
              <div>
                <span>{t("Advance after royalty", "정산 후 선인세 잔여")}</span>
                <strong>{live.royaltyAmount == null ? "—" : money(live.settledRemaining)}</strong>
              </div>
              <div>
                <span>{t("Additional royalty", "추가인세")}</span>
                <strong>{live.extraRoyalty == null ? "—" : money(live.extraRoyalty)}</strong>
              </div>
            </div>

            {breakdown ? (
              <p className="royalty-calc-breakdown" role="status">
                <strong>{t("Royalty breakdown", "인세 구간 계산")}</strong>
                {": "}
                {breakdown}
              </p>
            ) : null}

            {canEdit ? (
              <p className="royalty-calc-hint">
                {t(
                  "Stock = previous stock + printed − giveaway/destroyed − sales. Additional royalty is this year's royalty minus the remaining advance, and not below zero.",
                  "당기 재고 = 전년도 재고 + 인쇄 − 증정/파기 − 판매. 추가인세는 해당년도 인세에서 선인세 잔여를 뺀 금액이며 0보다 작지 않습니다."
                )}
              </p>
            ) : null}

            <div className="royalty-modal-actions">
              <button type="button" className="btn btn-ghost" onClick={closeEditor}>
                {canEdit ? t("Cancel", "취소") : t("Close", "닫기")}
              </button>
              {canEdit ? (
                <button
                  type="button"
                  className="btn btn-primary"
                  disabled={saving === editing || !data?.writeEnabled}
                  onClick={() => saveRow(editingRow)}
                >
                  {saving === editing
                    ? t("Submitting…", "제출 중…")
                    : t("Submit royalty report", "인세보고 제출")}
                </button>
              ) : null}
            </div>

            <div className="royalty-entry-grid royalty-entry-secondary">
              {(
                [
                  ["listPrice", t("Retail price (KRW)", "정가 (원)"), "number"],
                  ["netReceipts", t("Ebook net receipts", "전자책 순수입"), "number"],
                  ["pubDate", t("Publication date", "출간일"), "text"],
                  ["firstPrintRun", t("First print-run", "초판부수"), "number"],
                ] as const
              ).map(([key, label, inputKind]) => (
                <div className="form-row royalty-field-member" key={key}>
                  <label htmlFor={`pub-${key}`}>
                    {label}
                    {canEdit ? <span className="royalty-field-tag member-tag">{t("input", "입력")}</span> : null}
                  </label>
                  <input
                    id={`pub-${key}`}
                    type={inputKind === "number" ? "number" : "text"}
                    inputMode={inputKind === "number" ? "decimal" : undefined}
                    value={draft[key] ?? ""}
                    readOnly={!canEdit}
                    tabIndex={!canEdit ? -1 : undefined}
                    onWheel={(e) => {
                      if (inputKind === "number") e.currentTarget.blur();
                    }}
                    onChange={(e) => setDraft({ ...draft, [key]: e.target.value })}
                  />
                </div>
              ))}
            </div>

            <details className="royalty-contract-details">
              <summary>{t("Contract details", "계약 정보")}</summary>
              <dl>
                <div>
                  <dt>{t("Agreement date", "계약일")}</dt>
                  <dd>{editingRow.contractDate || "—"}</dd>
                </div>
                <div>
                  <dt>{t("Rights holder", "저작권사")}</dt>
                  <dd>{editingRow.rightsHolder || "—"}</dd>
                </div>
                <div>
                  <dt>{t("Advance", "선인세")}</dt>
                  <dd>
                    {money(editingRow.advance)} {editingRow.currency || ""}
                  </dd>
                </div>
                <div>
                  <dt>{t("Cumulative sales", "누적 판매")}</dt>
                  <dd>{copies(live.totalSold)}</dd>
                </div>
              </dl>
            </details>
          </div>
        </div>
      ) : null}
    </section>
  );
}

export default function RoyaltiesClient({
  initialData = null,
  initialError = "",
}: {
  initialData?: ApiResponse | null;
  initialError?: string;
}) {
  const { t } = useLang();
  const { data: session } = useSession();
  const [data, setData] = useState<ApiResponse | null>(initialData);
  const [error, setError] = useState(initialError);
  const [loading, setLoading] = useState(!initialData);
  const [previewPublisherId, setPreviewPublisherId] = useState("");
  const [query, setQuery] = useState("");
  const [year, setYear] = useState(String(new Date().getFullYear()));
  const [picked, setPicked] = useState<Record<string, boolean>>({});
  const [tab, setTab] = useState<Tab>("contracts");
  const [saving, setSaving] = useState("");
  const [notice, setNotice] = useState("");
  const [editionFilter, setEditionFilter] = useState<"all" | "single" | "set">("all");
  const [editing, setEditing] = useState<string | null>(null);
  function closeEditor() {
    setEditing(null);
  }
  const [draft, setDraft] = useState<Record<string, string>>({});
  const [account, setAccount] = useState({
    publisherId: "",
    loginId: "",
    password: "",
    active: "Y",
  });
  const [accountMsg, setAccountMsg] = useState("");

  const role = (session?.user as { role?: string } | undefined)?.role || data?.user.role;

  async function load(fresh = false) {
    setError("");
    setLoading(true);
    try {
      const freshFlag = fresh ? "&fresh=1" : "";
      const res = await fetch(`/api/royalties?year=${encodeURIComponent(year)}${freshFlag}`, { cache: "no-store" });
      const body = (await res.json()) as ApiResponse;
      if (!res.ok && !body.contracts) {
        setError(body.error || t("Could not load royalties.", "인세 목록을 불러오지 못했습니다."));
        return;
      }
      setData(body);
      if (body.error) setError(body.error);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    if (initialData && year === (initialData.year || year) && data === initialData) return;
    load().catch(() => setError(t("Could not load royalties.", "인세 목록을 불러오지 못했습니다.")));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [year]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    const rows = data?.contracts || [];
    if (!q) return rows;
    return rows.filter((row) =>
      [row.contractId, row.publisherName, row.title, row.format, row.advanceGroupId, row.webStatus, row.notes, row.royaltyRate]
        .join("\n")
        .toLowerCase()
        .includes(q)
    );
  }, [data, query]);

  const warnings = (data?.contracts || []).filter((row) => row.advanceWarning);

  function openEditor(row: RoyaltyReportRow) {
    const key = row.sourceRow || `${row.contractId}-${row.format}`;
    const next: Record<string, string> = {};
    for (const field of REPORT_FIELDS) {
      const value = (row as unknown as Record<string, unknown>)[field.key];
      next[field.key] = value == null ? "" : String(value);
    }
    next.reportComplete =
      row.webStatus === "입력완료" || row.webStatus === "승인" ? "complete" : "incomplete";
    setDraft(next);
    setEditing(key);
  }

  async function saveRow(row: RoyaltyReportRow) {
    const key = row.sourceRow || `${row.contractId}-${row.format}`;
    setSaving(key);
    setError("");
    setNotice("");
    const isAdmin = role === "admin";
    const fields: Record<string, string | number | null> = {};
    const live = liveSettlement(row, draft);
    if (!isAdmin) {
      const blank = ["printed", "destroyed", "salesQty"].some((field) => !(draft[field] || "").trim());
      if (blank) {
        setError(t("Enter print, giveaway/destroyed, and sales. Use 0 if none.", "인쇄·증정/파기·판매부수를 입력해 주세요. 없으면 0입니다."));
        setSaving("");
        return;
      }
      const putNumber = (scriptKey: string, draftKey: string) => {
        const text = (draft[draftKey] || "").trim().replace(/,/g, "");
        if (!text) return;
        const n = Number(text);
        if (Number.isFinite(n)) fields[scriptKey] = n;
      };
      const pubDate = (draft.pubDate || "").trim();
      if (pubDate) fields.pubDate = pubDate;
      putNumber("firstPrintRun", "firstPrintRun");
      putNumber("retailPrice", "listPrice");
      putNumber("ebookNetReceipts", "netReceipts");
      putNumber("printed2025", "printed");
      putNumber("destroyed2025", "destroyed");
      putNumber("salesQty", "salesQty");
      if (live.totalSold != null) fields.totalSold = live.totalSold;
    } else {
      const writeKey: Record<string, string> = {
        publisherName: "org",
        listPrice: "retailPrice",
        netReceipts: "ebookNetReceipts",
        printed: "printed2025",
        destroyed: "destroyed2025",
        stock: "currentStock",
        groupExtraRoyalty: "paymentDue",
      };
      for (const field of REPORT_FIELDS) {
        const scriptKey = writeKey[field.key] || field.key;
        const text = draft[field.key] ?? "";
        if (field.kind === "number") {
          fields[scriptKey] = text.trim() === "" ? null : Number(text.replace(/,/g, ""));
        } else {
          fields[scriptKey] = text;
        }
      }
    }
    try {
      const res = await fetch("/api/royalties/update", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          sourceRow: row.sourceRow,
          contractId: row.contractId,
          format: row.format,
          year,
          fields,
        }),
      });
      const body = (await res.json()) as { error?: string };
      if (!res.ok) {
        setError(body.error || t("Save failed.", "저장에 실패했습니다."));
        return;
      }
      if (!isAdmin) {
        setNotice(
          t(
            "Submitted. This title is now marked as entered.",
            "제출했습니다. 이 도서는 입력완료로 표시됩니다."
          )
        );
        setData((prev) => {
          if (!prev) return prev;
          return {
            ...prev,
            contracts: prev.contracts.map((item) =>
              item.sourceRow === row.sourceRow
                ? {
                    ...item,
                    webStatus: "입력완료",
                    printed: live.printed,
                    destroyed: live.destroyed,
                    salesQty: live.salesQty,
                    totalSold: live.totalSold,
                    stock: live.stock,
                    royaltyAmount: live.royaltyAmount,
                    groupExtraRoyalty: live.extraRoyalty,
                  }
                : item
            ),
          };
        });
      }
      setEditing(null);
      await load(true);
    } finally {
      setSaving("");
    }
  }

  async function issueAccount(e: FormEvent) {
    e.preventDefault();
    setAccountMsg("");
    setError("");
    const res = await fetch("/api/royalties/accounts", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(account),
    });
    const body = (await res.json()) as { error?: string; loginId?: string };
    if (!res.ok) {
      setError(body.error || t("Could not save the account.", "계정을 저장하지 못했습니다."));
      return;
    }
    setAccountMsg(t(`Issued ${body.loginId}.`, `${body.loginId} 계정을 발급했습니다.`));
    setAccount((prev) => ({ ...prev, password: "" }));
    await load(true);
  }

  const previewRows = previewPublisherId
    ? filtered.filter((row) => row.publisherId === previewPublisherId)
    : filtered;
  const previewPicker = (
    <label className="royalty-muted">
      {t("View as publisher", "출판사 화면 보기")}{" "}
      <select
        value={previewPublisherId}
        onChange={(e) => setPreviewPublisherId(e.target.value)}
      >
        <option value="">{t("Admin view", "관리자 화면")}</option>
        {(data?.publishers || [])
          .filter((item) => item.active.trim().toUpperCase() !== "N")
          .map((item) => (
            <option key={item.publisherId} value={item.publisherId}>
              {item.name}
            </option>
          ))}
      </select>
    </label>
  );

  if (role === "admin" && previewPublisherId) {
    return (
      <>
        <div className="container" style={{ paddingTop: 24 }}>
          <div className="royalty-toolbar">{previewPicker}</div>
        </div>
        <PublisherReport
          t={t}
          data={data}
          error={error}
          query={query}
          setQuery={setQuery}
          filtered={previewRows}
          year={year}
          editing={editing}
          draft={draft}
          setDraft={setDraft}
          openEditor={openEditor}
          closeEditor={closeEditor}
          saveRow={saveRow}
          saving={saving}
          load={load}
          readOnly
          loading={loading}
          notice={notice}
        />
      </>
    );
  }

  if (role !== "admin") {
    return (
      <PublisherReport
        loading={loading}
        t={t}
        data={data}
        error={error}
        query={query}
        setQuery={setQuery}
        filtered={filtered}
        year={year}
        editing={editing}
        draft={draft}
        setDraft={setDraft}
        openEditor={openEditor}
        closeEditor={closeEditor}
        saveRow={saveRow}
        saving={saving}
        load={load}
        notice={notice}
      />
    );
  }

  return (
    <section className="section">
      <div className="container">
        <div className="royalty-toolbar">{previewPicker}</div>
        <div className="section-head royalty-head">
          <div>
            <h2>{t("Royalty reports", "인세보고")}</h2>
            <p>
              {t(
                "Each publisher sees only the contracts for their issued ID.",
                "출판사는 발급된 아이디의 계약만 봅니다."
              )}
            </p>
          </div>
          <div className="royalty-user-bar">
            <div className="royalty-user-meta">
              <strong>{data?.user.name || session?.user?.name}</strong>
              <span>
                {role === "admin"
                  ? t("Administrator", "관리자")
                  : data?.user.org || ""}
              </span>
            </div>
            <button className="btn btn-secondary" type="button" onClick={() => signOut({ callbackUrl: "/" })}>
              {t("Sign out", "로그아웃")}
            </button>
          </div>
        </div>

        {error ? (
          <p className="royalty-banner" role="alert">
            {error}
          </p>
        ) : null}
        {data?.source === "unconfigured" ? (
          <p className="royalty-banner">
            {t(
              "The royalty sheet script is not configured yet. See sheets/ROYALTY-REPORT-SETUP.md.",
              "인세 시트 스크립트가 아직 연결되지 않았습니다. sheets/ROYALTY-REPORT-SETUP.md 를 확인해 주세요."
            )}
          </p>
        ) : null}
        {data?.syncedAt ? (
          <p className="royalty-source-ok">
            {t("Sheet sync", "시트 반영")} {data.syncedAt}
          </p>
        ) : null}

        {role === "admin" ? (
          <div className="royalty-toolbar">
            {(["contracts", "issues", "accounts"] as Tab[]).map((id) => (
              <button
                key={id}
                className={tab === id ? "btn btn-primary" : "btn btn-secondary"}
                type="button"
                onClick={() => setTab(id)}
              >
                {id === "contracts"
                  ? t("Contracts", "계약")
                  : id === "issues"
                    ? t("Issues", "이슈")
                    : t("Accounts", "계정")}
              </button>
            ))}
          </div>
        ) : null}

        {tab === "contracts" ? (
          <>
            {role === "admin" && warnings.length > 0 ? (
              <p className="royalty-banner">
                {t(
                  `${warnings.length} row(s) need an advance-relationship check.`,
                  `선인세 관계 확인필요 ${warnings.length}건`
                )}
              </p>
            ) : null}
            <div className="royalty-toolbar">
              <label>
                {t("Year", "연도")}{" "}
                <input
                  className="royalty-search"
                  style={{ width: 90, minWidth: 90 }}
                  value={year}
                  onChange={(e) => setYear(e.target.value.replace(/[^\d]/g, "").slice(0, 4))}
                />
              </label>
              {role === "admin" ? (
                <button
                  className="btn btn-secondary"
                  type="button"
                  onClick={async () => {
                    await fetch("/api/royalties/open-year", {
                      method: "POST",
                      headers: { "Content-Type": "application/json" },
                      body: JSON.stringify({ year }),
                    });
                    await load(true);
                  }}
                >
                  {t("Open year rows", "올해 행 만들기")}
                </button>
              ) : null}
              <input
                className="royalty-search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder={t("Search title, publisher, contract…", "도서명, 출판사, 계약번호 검색")}
                aria-label={t("Search", "검색")}
              />
              <a
                className="btn btn-secondary"
                href={`/api/royalties/export?year=${encodeURIComponent(year)}&q=${encodeURIComponent(query)}`}
              >
                {t("Download Excel", "엑셀 다운로드")}
              </a>
              <div className="royalty-filters" role="group" aria-label={t("Edition filter", "판형 필터")}>
                {(
                  [
                    ["all", t("All", "전체")],
                    ["single", t("Single", "단권")],
                    ["set", t("Box set", "세트")],
                  ] as const
                ).map(([id, label]) => (
                  <button
                    key={id}
                    type="button"
                    className={editionFilter === id ? "btn btn-primary" : "btn btn-secondary"}
                    aria-pressed={editionFilter === id}
                    onClick={() => setEditionFilter(id)}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>
            {role === "admin" && data?.reminder ? (
              <p className="royalty-banner">{data.reminder}</p>
            ) : null}
            {role === "admin" ? (
              <div className="royalty-totals">
                {(data?.publishersProgress || []).slice(0, 8).map((item) => (
                  <div className="royalty-total-chip" key={item.key}>
                    <span>{item.key}</span>
                    <strong>
                      {item.approved}/{item.total}
                    </strong>
                    <span>
                      {t("missing", "미입력")} {item.missing}
                    </span>
                  </div>
                ))}
              </div>
            ) : null}
            {role === "admin" ? (
              <div className="royalty-toolbar">
                {(data?.rightsholdersProgress || []).map((item) => (
                  <a
                    key={item.key}
                    className="btn btn-secondary"
                    href={`/api/royalties/export?year=${encodeURIComponent(year)}&rightsholder=${encodeURIComponent(item.key)}`}
                  >
                    {item.key} {item.approved}
                  </a>
                ))}
                <a className="btn btn-primary" href={`/api/royalties/export?year=${encodeURIComponent(year)}&zip=1`}>
                  {t("All rightsholders zip", "저작권사별 전체 zip")}
                </a>
                <button
                  className="btn btn-primary"
                  type="button"
                  onClick={async () => {
                    const sourceRows = filtered
                      .filter((row) => picked[row.sourceRow] && row.webStatus === "입력완료")
                      .map((row) => row.sourceRow);
                    if (!sourceRows.length) return;
                    await fetch("/api/royalties/approve", {
                      method: "POST",
                      headers: { "Content-Type": "application/json" },
                      body: JSON.stringify({ year, sourceRows }),
                    });
                    setPicked({});
                    await load(true);
                  }}
                >
                  {t("Approve selected", "선택 승인")}
                </button>
              </div>
            ) : null}
            <p className="royalty-muted">
              {filtered.length} / {data?.count ?? 0}
            </p>
            <div className="royalty-table-wrap">
              <table className="royalty-table royalty-table-list">
                <thead>
                  <tr>
                    <th>{t("Agreement date", "계약일")}</th>
                    <th>{t("Title", "도서")}</th>
                    <th>{t("Publisher", "출판사")}</th>
                    <th>{t("Rights holder", "저작권사")}</th>
                    <th>{t("Royalty rate", "인세율")}</th>
                    <th>{t("Advance", "선인세")}</th>
                    <th>{t("Currency", "통화")}</th>
                    <th></th>
                    <th>{t("Status", "완료여부")}</th>
                  </tr>
                </thead>
                <tbody>
                  {filtered
                    .filter((row) => editionFilter === "all" || editionKind(row) === editionFilter)
                    .map((row) => {
                    const key = row.sourceRow || `${row.contractId}-${row.format}`;
                    const open = editing === key;
                    const formula = formulaCurrentStock(row);
                    return (
                      <Fragment key={key}>
                        <tr>
                          <td>
                            {role === "admin" && row.webStatus === "입력완료" ? (
                              <input
                                type="checkbox"
                                checked={Boolean(picked[row.sourceRow])}
                                onChange={(e) =>
                                  setPicked((prev) => ({ ...prev, [row.sourceRow]: e.target.checked }))
                                }
                                aria-label={t("Select for approval", "승인 선택")}
                              />
                            ) : null}{" "}
                            {row.contractDate || "—"}
                          </td>
                          <td>
                            <span className={`royalty-kind-badge ${editionKind(row) === "set" ? "is-set" : "is-single"}`}>
                              {editionKind(row) === "set" ? t("Box set", "세트") : t("Single", "단권")}
                            </span>{" "}
                            {row.title}
                            <div className="royalty-muted">
                              {t("Prev stock", "전년재고")} {copies(row.prevStock)}
                              {" · "}
                              {t("Advance left", "선인세 잔여")} {money(row.remainingAdvance)}
                              {" · "}
                              {t("Rate", "인세율")} {row.royaltyRate || "—"}
                            </div>
                            {role === "admin" && row.advanceWarning ? (
                              <div className="royalty-banner" style={{ margin: "6px 0 0", padding: "4px 8px" }}>
                                {t("Check the advance link", "선인세 관계 확인필요")}
                              </div>
                            ) : null}
                          </td>
                          <td>{row.publisherName}</td>
                          <td>{row.rightsHolder || "—"}</td>
                          <td>{row.royaltyRate || "—"}</td>
                          <td>{money(row.advance)}</td>
                          <td>{row.currency || "—"}</td>
                          <td>
                            {data?.canEdit ? (
                              <button className="btn btn-secondary" type="button" onClick={() => openEditor(row)}>
                                {t("Enter", "입력")}
                              </button>
                            ) : null}
                          </td>
                          <td>
                            <span className={`royalty-status-badge is-${reportStatusKind(row.webStatus)}`}>
                              {statusText(row.webStatus, t)}
                            </span>
                            {row.flags?.length ? (
                              <div className="royalty-muted">{row.flags.join(", ")}</div>
                            ) : null}
                          </td>
                        </tr>
                        {open ? (
                          <tr>
                            <td colSpan={9}>
                              <div className="form-card" style={{ margin: 12 }}>
                                {REPORT_FIELDS.map((field) => {
                                  const scriptKey =
                                    field.key === "publisherName"
                                      ? "org"
                                      : field.key === "listPrice"
                                        ? "retailPrice"
                                        : field.key === "netReceipts"
                                          ? "ebookNetReceipts"
                                          : field.key === "printed"
                                            ? "printed2025"
                                            : field.key === "destroyed"
                                              ? "destroyed2025"
                                              : field.key === "stock"
                                                ? "currentStock"
                                                : field.key === "groupExtraRoyalty"
                                                  ? "paymentDue"
                                                  : field.key;
                                  const editable =
                                    role === "admin" ||
                                    PUBLISHER_WRITE_KEYS.includes(
                                      scriptKey as (typeof PUBLISHER_WRITE_KEYS)[number]
                                    );
                                  return (
                                    <div className="form-row" key={field.key}>
                                      <label htmlFor={`${key}-${field.key}`}>
                                        {t(field.en, field.ko)}
                                      </label>
                                      <input
                                        id={`${key}-${field.key}`}
                                        disabled={!editable}
                                        value={draft[field.key] ?? ""}
                                        onChange={(e) =>
                                          setDraft((prev) => ({ ...prev, [field.key]: e.target.value }))
                                        }
                                      />
                                      {field.key === "stock" && formula != null ? (
                                        <p className="royalty-muted">
                                          {t("Calculated", "계산값")} {money(formula)}
                                        </p>
                                      ) : null}
                                    </div>
                                  );
                                })}
                                <button
                                  className="btn btn-primary"
                                  type="button"
                                  disabled={saving === key || !data?.writeEnabled}
                                  onClick={() => saveRow(row)}
                                >
                                  {saving === key
                                    ? t("Saving…", "저장 중…")
                                    : t("Save royalty report", "인세보고 저장")}
                                </button>
                              </div>
                            </td>
                          </tr>
                        ) : null}
                      </Fragment>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </>
        ) : null}

        {tab === "issues" && role === "admin" ? (
          <div className="royalty-table-wrap">
            <table className="royalty-table">
              <thead>
                <tr>
                  <th>ID</th>
                  <th>{t("Severity", "중요도")}</th>
                  <th>{t("Type", "유형")}</th>
                  <th>{t("Publisher", "출판사")}</th>
                  <th>{t("Problem", "문제")}</th>
                  <th>{t("Status", "처리상태")}</th>
                </tr>
              </thead>
              <tbody>
                {(data?.issues || []).map((issue) => (
                  <tr key={issue.issueId || issue.problem}>
                    <td>{issue.issueId}</td>
                    <td>{issue.severity}</td>
                    <td>{issue.type}</td>
                    <td>{issue.publisherName}</td>
                    <td>
                      {issue.problem}
                      {issue.action ? <div className="royalty-muted">{issue.action}</div> : null}
                    </td>
                    <td>{issue.status}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : null}

        {tab === "accounts" && role === "admin" ? (
          <>
          <p className="royalty-muted">
            {t(
              "Bulk issue creates an ID and a random password for every active publisher that does not have a login yet. The sheet stores only the hash. Download and keep the CSV; it is not saved.",
              "일괄 발급은 로그인 아이디가 없는 활성 출판사에 아이디와 임의 비밀번호를 만듭니다. 시트에는 해시만 저장됩니다. CSV는 이 다운로드에만 있으니 따로 보관하세요."
            )}
          </p>
          <p>
            <a className="btn btn-secondary" href="/api/royalties/accounts/bulk" onClick={(e) => {
              e.preventDefault();
              fetch("/api/royalties/accounts/bulk", { method: "POST" })
                .then(async (res) => {
                  if (!res.ok) {
                    const body = (await res.json().catch(() => ({}))) as { error?: string };
                    setError(body.error || t("Bulk issue failed.", "일괄 발급에 실패했습니다."));
                    return;
                  }
                  const blob = await res.blob();
                  const url = URL.createObjectURL(blob);
                  const link = document.createElement("a");
                  link.href = url;
                  link.download = "publisher-logins-once.csv";
                  link.click();
                  URL.revokeObjectURL(url);
                  await load(true);
                })
                .catch(() => setError(t("Bulk issue failed.", "일괄 발급에 실패했습니다.")));
            }}>
              {t("Issue logins for publishers without one", "계정 없는 출판사 일괄 발급")}
            </a>
          </p>
          <form className="form-card" onSubmit={issueAccount} style={{ maxWidth: 480 }}>
            <div className="form-row">
              <label htmlFor="publisherId">{t("Publisher", "출판사")}</label>
              <select
                id="publisherId"
                required
                value={account.publisherId}
                onChange={(e) => {
                  const publisher = (data?.publishers || []).find(
                    (item) => item.publisherId === e.target.value
                  );
                  setAccount((prev) => ({
                    ...prev,
                    publisherId: e.target.value,
                    loginId: publisher?.loginId || prev.loginId,
                    active: publisher?.active || "Y",
                  }));
                }}
              >
                <option value="">{t("Select", "선택")}</option>
                {(data?.publishers || []).map((publisher) => (
                  <option key={publisher.publisherId} value={publisher.publisherId}>
                    {publisher.publisherId} {publisher.name}
                    {publisher.active === "N" ? " (inactive)" : ""}
                  </option>
                ))}
              </select>
            </div>
            <div className="form-row">
              <label htmlFor="loginId">{t("Login ID", "로그인 아이디")}</label>
              <input
                id="loginId"
                required
                value={account.loginId}
                onChange={(e) => setAccount((prev) => ({ ...prev, loginId: e.target.value }))}
              />
            </div>
            <div className="form-row">
              <label htmlFor="newPassword">{t("New password", "새 비밀번호")}</label>
              <input
                id="newPassword"
                type="password"
                required
                minLength={8}
                autoComplete="new-password"
                value={account.password}
                onChange={(e) => setAccount((prev) => ({ ...prev, password: e.target.value }))}
              />
            </div>
            <div className="form-row">
              <label htmlFor="active">active</label>
              <select
                id="active"
                value={account.active}
                onChange={(e) => setAccount((prev) => ({ ...prev, active: e.target.value }))}
              >
                <option value="Y">Y</option>
                <option value="N">N</option>
              </select>
            </div>
            {accountMsg ? <p className="royalty-source-ok">{accountMsg}</p> : null}
            <button className="btn btn-primary" type="submit">
              {t("Issue / reset password", "발급 / 비밀번호 재설정")}
            </button>
            <p className="form-note">
              {t("Passwords are stored as hashes.", "비밀번호는 해시로만 저장됩니다.")}
            </p>
          </form>
          </>
        ) : null}
      </div>
    </section>
  );
}

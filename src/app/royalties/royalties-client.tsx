"use client";

import { FormEvent, useEffect, useMemo, useState } from "react";
import { signOut, useSession } from "next-auth/react";
import { useLang } from "@/context/LangContext";
import {
  RENEWAL_END,
  RENEWAL_HOPE,
  expirationWatch,
  expirationWatchLabel,
  normalizeRenewalChoice,
  renewalChoiceKind,
  renewalChoiceLabel,
  type ExpirationWatch,
} from "@/lib/royalty-expiration";
import {
  REPORT_FIELDS,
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

function royaltyRowKey(row: RoyaltyReportRow): string {
  return [row.sourceTab, row.sourceRow, row.contractId, row.format].filter(Boolean).join(":") || `${row.contractId}-${row.format}`;
}

function rowWatch(row: RoyaltyReportRow): ExpirationWatch | null {
  return expirationWatch(row.expiration);
}

function RenewalBadges({
  row,
  lang,
}: {
  row: RoyaltyReportRow;
  lang: string;
}) {
  const watch = rowWatch(row);
  if (!watch) return null;
  const locale = lang === "ko" ? "ko" : "en";
  const renewal = renewalChoiceKind(row.renewalIntent);
  return (
    <span className="royalty-renewal-badges">
      <span className={`royalty-expire-badge is-${watch.kind}`}>
        {expirationWatchLabel(watch, locale)}
      </span>
      <span className={`royalty-renewal-badge is-${renewal}`}>
        {renewalChoiceLabel(row.renewalIntent, locale)}
      </span>
    </span>
  );
}

function RenewalCheckCard({
  t,
  lang,
  watch,
  value,
  canEdit,
  onChange,
}: {
  t: (en: string, ko: string) => string;
  lang: string;
  watch: ExpirationWatch;
  value: string;
  canEdit: boolean;
  onChange: (next: string) => void;
}) {
  const locale = lang === "ko" ? "ko" : "en";
  const selected = normalizeRenewalChoice(value);
  const choose = (next: string) => {
    if (!canEdit) return;
    onChange(selected === next ? "" : next);
  };
  return (
    <div className={`royalty-renewal-card is-${watch.kind}`}>
      <div className="royalty-renewal-card-date">
        <span>{t("Contract end date", "계약 만료일")}</span>
        <strong>{watch.iso}</strong>
        <span className={`royalty-expire-badge is-${watch.kind}`}>
          {expirationWatchLabel(watch, locale)}
        </span>
      </div>
      <div className="royalty-renewal-choices" role="group" aria-label={t("Renewal choice", "재계약 여부")}>
        <span className="royalty-renewal-choice-label">{t("Renewal", "재계약 여부")}</span>
        <button
          type="button"
          className={`royalty-renewal-choice ${selected === RENEWAL_HOPE ? "is-selected is-hope" : ""}`}
          aria-pressed={selected === RENEWAL_HOPE}
          disabled={!canEdit}
          onClick={() => choose(RENEWAL_HOPE)}
        >
          {t("Wants to renew", "재계약 희망")}
        </button>
        <button
          type="button"
          className={`royalty-renewal-choice ${selected === RENEWAL_END ? "is-selected is-end" : ""}`}
          aria-pressed={selected === RENEWAL_END}
          disabled={!canEdit}
          onClick={() => choose(RENEWAL_END)}
        >
          {t("End the contract", "계약 종료")}
        </button>
      </div>
    </div>
  );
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
  adminMode,
  embedded,
  picked,
  onPick,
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
  adminMode?: boolean;
  embedded?: boolean;
  picked?: Record<string, boolean>;
  onPick?: (sourceRow: string, checked: boolean) => void;
}) {
  const { lang } = useLang();
  const canEdit = !readOnly;
  const editingRow = filtered.find((row) => royaltyRowKey(row) === editing);
  const counts = useMemo(() => {
    let missing = 0;
    let submitted = 0;
    let approved = 0;
    for (const row of filtered) {
      const status = reportStatusKind(row.webStatus);
      if (status === "approved") approved += 1;
      else if (status === "submitted") submitted += 1;
      else missing += 1;
    }
    return { missing, submitted, approved, total: filtered.length };
  }, [filtered]);
  const visible = filtered;
  const live = editingRow ? liveSettlement(editingRow, draft) : null;
  const editingWatch = editingRow ? rowWatch(editingRow) : null;
  const progress = counts.total
    ? Math.round(((counts.submitted + counts.approved) / counts.total) * 100)
    : 0;

  const report = (
    <>
      <div className={embedded ? undefined : "container"}>
        {embedded ? null : (
        <div className="section-head royalty-head">
          <div>
            <h2>{t(`${year} royalty report`, `${year}년 인세보고`)}</h2>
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
        )}

        <div className="royalty-summary" aria-label={t("Report summary", "인세보고 요약")}>
          <div className="royalty-summary-card">
            <span>{t("All", "전체")}</span>
            <strong>{data ? counts.total : "—"}</strong>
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
          <input
            className="royalty-search"
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={
              adminMode
                ? t("Search title, publisher, or rights holder…", "도서명, 출판사, 저작권사 검색…")
                : t("Search title or rights holder…", "도서명, 저작권사 검색…")
            }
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
        ) : data?.source === "google_sheets" && !error ? null : (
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
                    {adminMode
                      ? t("No contracts found.", "계약이 없습니다.")
                      : t("No contracts found for your account.", "계정에 연결된 계약이 없습니다.")}
                  </td>
                </tr>
              ) : (
                visible.map((row) => {
                  const main = listTitle(row);
                  const status = reportStatusKind(row.webStatus);
                  return (
                    <tr
                      key={royaltyRowKey(row)}
                      className="royalty-row-click"
                      onClick={() => openEditor(row)}
                    >
                      <td className="cell-title">
                        <div className="royalty-title-cell">
                          <strong title={row.title}>{main}</strong>
                          {main !== row.title ? (
                            <span className="royalty-sub" title={row.title}>
                              {row.title.replace(/\s*\[[^\]]+\]\s*$/, "")}
                            </span>
                          ) : null}
                          {adminMode && row.publisherName ? (
                            <span className="royalty-sub">{row.publisherName}</span>
                          ) : null}
                          {row.rightsHolder ? (
                            <span className="royalty-sub">{row.rightsHolder}</span>
                          ) : null}
                          <RenewalBadges row={row} lang={lang} />
                        </div>
                      </td>
                      <td className="cell-rate" data-label={t("Royalty rate", "인세율")}>
                        <div className="cell-clamp" title={row.royaltyRate}>{row.royaltyRate || "—"}</div>
                      </td>
                      <td className="royalty-nowrap cell-stock" data-label={t("Previous stock", "전년도 재고")}>{copies(row.prevStock)}</td>
                      <td className="royalty-nowrap cell-advance" data-label={t("Advance left", "선인세 잔여")}>{money(row.remainingAdvance)}</td>
                      <td className="cell-status" data-label={t("Status", "제출 상태")}>
                        {adminMode && row.webStatus === "입력완료" ? (
                          <input
                            type="checkbox"
                            checked={Boolean(picked?.[row.sourceRow])}
                            onClick={(event) => event.stopPropagation()}
                            onChange={(event) => onPick?.(row.sourceRow, event.target.checked)}
                            aria-label={t("Select for approval", "승인 선택")}
                          />
                        ) : null}{" "}
                        <span className={`royalty-status-badge is-${status}`}>
                          {statusText(row.webStatus, t)}
                        </span>
                        {adminMode && row.flags?.length ? (
                          <div className="royalty-muted">{row.flags.join(", ")}</div>
                        ) : null}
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
              {!canEdit ? (
                <span className="royalty-muted">
                  {t("View only", "조회만 가능")}
                </span>
              ) : null}
            </div>

            {editingWatch ? (
              <RenewalCheckCard
                t={t}
                lang={lang}
                watch={editingWatch}
                value={draft.renewalIntent ?? editingRow?.renewalIntent ?? ""}
                canEdit={canEdit}
                onChange={(next) => setDraft({ ...draft, renewalIntent: next })}
              />
            ) : null}

            <div className="royalty-keyfacts">
              <div>
                <span>{t("Royalty rate", "인세율")}</span>
                <strong>{editingRow.royaltyRate || "—"}</strong>
              </div>
              <div>
                <span>{t("Previous stock", "전년도 재고")}</span>
                <strong>{copies(editingRow.prevStock)}</strong>
              </div>
              <div>
                <span>{t("Advance left", "선인세 잔여")}</span>
                <strong>{money(editingRow.remainingAdvance)}</strong>
              </div>
              <div>
                <span>{t("Retail price", "정가")}</span>
                <strong>{money(editingRow.listPrice)}</strong>
              </div>
            </div>

            <div className="royalty-entry-grid">
              {(
                [
                  ["printed", t("Year printed copies", "해당년도 인쇄부수")],
                  ["destroyed", t("Giveaway / destroyed", "증정·파기부수")],
                  ["salesQty", t("Year sales copies", "해당년도 판매부수")],
                ] as const
              ).map(([key, label]) => (
                <div className="form-row royalty-field-member" key={key}>
                  <label htmlFor={`pub-${key}`}>{label}</label>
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
                  <label htmlFor={`pub-${key}`}>{label}</label>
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
                <div>
                  <dt>{t("Contract end date", "계약 만료일")}</dt>
                  <dd>{editingRow.expiration || "—"}</dd>
                </div>
              </dl>
            </details>
          </div>
        </div>
      ) : null}
    </>
  );

  if (embedded) return report;
  return <section className="section">{report}</section>;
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
    return rows.filter((row) => {
      const watch = expirationWatch(row.expiration);
      return [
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
        .toLowerCase()
        .includes(q);
    });
  }, [data, query]);

  const warnings = (data?.contracts || []).filter((row) => row.advanceWarning);

  function openEditor(row: RoyaltyReportRow) {
    const key = royaltyRowKey(row);
    const next: Record<string, string> = {};
    for (const field of REPORT_FIELDS) {
      const value = (row as unknown as Record<string, unknown>)[field.key];
      next[field.key] = value == null ? "" : String(value);
    }
    next.reportComplete =
      row.webStatus === "입력완료" || row.webStatus === "승인" ? "complete" : "incomplete";
    next.renewalIntent = normalizeRenewalChoice(row.renewalIntent);
    setDraft(next);
    setEditing(key);
  }

  async function saveRow(row: RoyaltyReportRow) {
    const key = royaltyRowKey(row);
    setSaving(key);
    setError("");
    setNotice("");
    const fields: Record<string, string | number | null> = {};
    const live = liveSettlement(row, draft);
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
    if (rowWatch(row)) {
      fields.renewalIntent = normalizeRenewalChoice(draft.renewalIntent);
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
                  renewalIntent: rowWatch(row)
                    ? normalizeRenewalChoice(draft.renewalIntent)
                    : item.renewalIntent,
                }
              : item
          ),
        };
      });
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
            </div>
            {role === "admin" ? (
              <div className="royalty-toolbar">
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
            <PublisherReport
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
              loading={loading}
              notice={notice}
              adminMode
              embedded
              picked={picked}
              onPick={(sourceRow, checked) =>
                setPicked((prev) => ({ ...prev, [sourceRow]: checked }))
              }
            />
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

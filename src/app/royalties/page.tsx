"use client";

import { FormEvent, Fragment, useEffect, useMemo, useState } from "react";
import { signOut, useSession } from "next-auth/react";
import { useLang } from "@/context/LangContext";
import {
  PUBLISHER_WRITE_KEYS,
  REPORT_FIELDS,
  formulaCurrentStock,
  type RoyaltyIssue,
  type RoyaltyPublisherAccount,
  type RoyaltyReportRow,
} from "@/lib/royalty-report";

type Tab = "contracts" | "issues" | "accounts";

type ApiResponse = {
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

export default function RoyaltiesPage() {
  const { t } = useLang();
  const { data: session } = useSession();
  const [data, setData] = useState<ApiResponse | null>(null);
  const [error, setError] = useState("");
  const [query, setQuery] = useState("");
  const [year, setYear] = useState(String(new Date().getFullYear()));
  const [picked, setPicked] = useState<Record<string, boolean>>({});
  const [tab, setTab] = useState<Tab>("contracts");
  const [saving, setSaving] = useState("");
  const [editing, setEditing] = useState<string | null>(null);
  const [draft, setDraft] = useState<Record<string, string>>({});
  const [account, setAccount] = useState({
    publisherId: "",
    loginId: "",
    password: "",
    active: "Y",
  });
  const [accountMsg, setAccountMsg] = useState("");

  const role = (session?.user as { role?: string } | undefined)?.role || data?.user.role;

  async function load() {
    setError("");
    const res = await fetch(`/api/royalties?fresh=1&year=${encodeURIComponent(year)}`, { cache: "no-store" });
    const body = (await res.json()) as ApiResponse;
    if (!res.ok && !body.contracts) {
      setError(body.error || t("Could not load royalties.", "인세 목록을 불러오지 못했습니다."));
      return;
    }
    setData(body);
    if (body.error) setError(body.error);
  }

  useEffect(() => {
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
    setDraft(next);
    setEditing(key);
  }

  async function saveRow(row: RoyaltyReportRow) {
    const key = row.sourceRow || `${row.contractId}-${row.format}`;
    setSaving(key);
    setError("");
    const isAdmin = role === "admin";
    const fields: Record<string, string | number | null> = {};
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
      if (!isAdmin && !PUBLISHER_WRITE_KEYS.includes(scriptKey as (typeof PUBLISHER_WRITE_KEYS)[number])) {
        continue;
      }
      const text = draft[field.key] ?? "";
      if (field.kind === "number") {
        fields[scriptKey] = text.trim() === "" ? null : Number(text.replace(/,/g, ""));
      } else {
        fields[scriptKey] = text;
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
      setEditing(null);
      await load();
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
    await load();
  }

  return (
    <section className="section">
      <div className="container">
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
                    await load();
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
                    await load();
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
                  {filtered.map((row) => {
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
                            {row.title}
                            <div className="royalty-muted">{row.format}</div>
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
                            {row.webStatus === "승인"
                              ? t("Approved", "승인")
                              : row.webStatus === "입력완료"
                                ? t("Complete", "입력완료")
                                : t("Not entered", "미입력")}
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
                  await load();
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

import { revalidateTag, unstable_cache } from "next/cache";
import {
  applyGroupExtraRoyalty,
  contractFromSheet,
  type RoyaltyIssue,
  type RoyaltyPublisherAccount,
  type RoyaltyReportRow,
  type RoyaltySnapshot,
} from "@/lib/royalty-report";

type ScriptOk = {
  ok?: boolean;
  message?: string;
  publishers?: Record<string, unknown>[];
  contracts?: Record<string, unknown>[];
  issues?: Record<string, unknown>[];
  syncedAt?: string;
  year?: string;
  reminder?: string;
  loginId?: string;
  publisherId?: string;
  name?: string;
  active?: string;
  passwordHash?: string;
  submittedAt?: string;
};

type PublisherCredential = {
  loginId: string;
  publisherId: string;
  name: string;
  active: string;
  passwordHash: string;
};

const SNAPSHOT_TAG = "royalty-snapshot";
const CREDENTIAL_TAG = "royalty-credentials";
const SNAPSHOT_REVALIDATE_SEC = 300;
const CREDENTIAL_REVALIDATE_SEC = 300;

export function royaltyReportConfigured(): boolean {
  return Boolean(
    process.env.ROYALTY_REPORT_SCRIPT_URL?.trim() &&
      process.env.ROYALTY_REPORT_SCRIPT_SECRET?.trim()
  );
}

function expireTag(tag: string): void {
  try {
    revalidateTag(tag, { expire: 0 });
  } catch {
    // A cache miss on the next read is enough if tag expiry is unavailable.
  }
}

/** Drop cached snapshots so the next read sees submits, approvals, and new year rows. */
export function bustRoyaltyReportCache(): void {
  expireTag(SNAPSHOT_TAG);
}

/** Drop cached login records after an account is issued or a password changes. */
export function bustRoyaltyCredentialCache(): void {
  expireTag(CREDENTIAL_TAG);
}

async function callScript(action: string, body: Record<string, unknown>): Promise<ScriptOk> {
  const url = process.env.ROYALTY_REPORT_SCRIPT_URL?.trim();
  const secret = process.env.ROYALTY_REPORT_SCRIPT_SECRET?.trim();
  if (!url || !secret) {
    throw new Error("ROYALTY_REPORT_SCRIPT_URL is not set");
  }
  const res = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ secret, action, ...body }),
    cache: "no-store",
    redirect: "follow",
  });
  const data = (await res.json().catch(() => ({}))) as ScriptOk;
  if (!res.ok || data.ok === false) {
    throw new Error(data.message || `Royalty script HTTP ${res.status}`);
  }
  return data;
}

function publisherFromSheet(row: Record<string, unknown>): RoyaltyPublisherAccount | null {
  const publisherId = String(row.publisher_id || "").trim();
  if (!publisherId) return null;
  return {
    publisherId,
    name: String(row["출판사명"] || "").trim(),
    loginId: String(row.login_id || "").trim(),
    active: String(row.active || "").trim(),
    note: String(row["비고"] || "").trim(),
    contractCount: String(row["계약행수"] || "").trim(),
  };
}

function issueFromSheet(row: Record<string, unknown>): RoyaltyIssue | null {
  const issueId = String(row.issue_id || "").trim();
  const problem = String(row["문제"] || "").trim();
  if (!issueId && !problem) return null;
  return {
    issueId,
    severity: String(row["중요도"] || "").trim(),
    type: String(row["유형"] || "").trim(),
    sourceRow: String(row["원본행(rights)"] || "").trim(),
    contractId: String(row.contract_id || "").trim(),
    publisherName: String(row["출판사명"] || "").trim(),
    problem,
    action: String(row["확인·조치 방법"] || "").trim(),
    status: String(row["처리상태"] || "").trim(),
    closedAt: String(row["처리일시"] || "").trim(),
  };
}

async function fetchRoyaltySnapshot(year: string, forceRefresh = false): Promise<RoyaltySnapshot> {
  const data = await callScript("snapshot", {
    year,
    forceRefresh,
    syncMaster: forceRefresh,
  });
  const contracts = applyGroupExtraRoyalty(
    (data.contracts || [])
      .map(contractFromSheet)
      .filter((row): row is RoyaltyReportRow => Boolean(row))
  );
  return {
    publishers: (data.publishers || [])
      .map(publisherFromSheet)
      .filter((row): row is RoyaltyPublisherAccount => Boolean(row)),
    contracts,
    issues: (data.issues || [])
      .map(issueFromSheet)
      .filter((row): row is RoyaltyIssue => Boolean(row)),
    syncedAt: data.syncedAt || null,
    year: data.year || year,
    reminder: data.reminder || "",
  };
}

/**
 * Shared server cache of the full snapshot.
 * Callers must still filter by the signed-in publisher before responding.
 */
const readCachedSnapshot = unstable_cache(
  async (year: string) => fetchRoyaltySnapshot(year, false),
  ["royalty-snapshot-v4"],
  { revalidate: SNAPSHOT_REVALIDATE_SEC, tags: [SNAPSHOT_TAG] }
);

export async function loadRoyaltySnapshot(fresh = false, year?: string): Promise<RoyaltySnapshot> {
  const key = year || String(new Date().getFullYear());
  if (fresh) {
    const snapshot = await fetchRoyaltySnapshot(key, true);
    bustRoyaltyReportCache();
    return snapshot;
  }
  return readCachedSnapshot(key);
}

async function fetchPublisherCredential(loginId: string): Promise<PublisherCredential | null> {
  let data: ScriptOk;
  try {
    data = await callScript("credential", { loginId });
  } catch (err) {
    if (err instanceof Error && /not found/i.test(err.message)) return null;
    throw err;
  }
  if (!data.publisherId || !data.passwordHash) return null;
  return {
    loginId: data.loginId || loginId,
    publisherId: data.publisherId,
    name: data.name || data.publisherId,
    active: data.active || "",
    passwordHash: data.passwordHash,
  };
}

const readCachedCredential = unstable_cache(
  async (loginId: string) => fetchPublisherCredential(loginId),
  ["royalty-credential-v2"],
  { revalidate: CREDENTIAL_REVALIDATE_SEC, tags: [CREDENTIAL_TAG] }
);

export async function publisherCredential(loginId: string): Promise<PublisherCredential | null> {
  const key = loginId.trim().toLowerCase();
  if (!key) return null;
  return readCachedCredential(key);
}

export async function setPublisherAccount(input: {
  publisherId: string;
  loginId: string;
  passwordHash: string;
  active: string;
}): Promise<void> {
  await callScript("setAccount", input);
  bustRoyaltyReportCache();
  bustRoyaltyCredentialCache();
}

export async function submitRoyaltyReport(input: {
  sourceRow: string;
  contractId: string;
  format: string;
  publisherId: string;
  asAdmin: boolean;
  year?: string;
  fields: Record<string, string | number | null>;
}): Promise<string> {
  const data = await callScript("submitReport", input);
  bustRoyaltyReportCache();
  return data.submittedAt || "";
}

export async function approveRoyaltyRows(year: string, sourceRows: string[]): Promise<number> {
  const data = await callScript("approve", { year, sourceRows });
  bustRoyaltyReportCache();
  return Number((data as { approved?: number }).approved || 0);
}

export async function openRoyaltyYear(year: string): Promise<number> {
  const data = await callScript("openYear", { year });
  bustRoyaltyReportCache();
  return Number((data as { added?: number }).added || 0);
}

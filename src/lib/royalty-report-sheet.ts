import { revalidateTag, unstable_cache } from "next/cache";
import { after } from "next/server";
import { mkdir, open, readFile, unlink, writeFile } from "fs/promises";
import { tmpdir } from "os";
import { join } from "path";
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
const SNAPSHOT_STALE_MS = 30 * 60 * 1000;

type SnapshotMemory = {
  snapshot: RoyaltySnapshot;
  savedAt: number;
};

const memorySnapshots = new Map<string, SnapshotMemory>();
const inflightSnapshots = new Map<string, Promise<RoyaltySnapshot>>();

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

function currentSnapshotYears(): string[] {
  const year = new Date().getFullYear();
  return [String(year - 1), String(year), String(year + 1)];
}

function forgetRememberedSnapshots(): void {
  memorySnapshots.clear();
  for (const year of currentSnapshotYears()) {
    void unlink(snapshotDiskPath(year)).catch(() => {
      /* a missing temp file is already a cache miss */
    });
    void unlink(snapshotLockPath(year)).catch(() => {
      /* a missing lock file is already clear */
    });
  }
}

/** Drop cached snapshots so the next read sees submits, approvals, and new year rows. */
export function bustRoyaltyReportCache(): void {
  expireTag(SNAPSHOT_TAG);
  forgetRememberedSnapshots();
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

function snapshotDiskPath(year: string): string {
  return join(tmpdir(), `lena-royalty-snapshot-${year}.json`);
}

function snapshotLockPath(year: string): string {
  return join(tmpdir(), `lena-royalty-snapshot-${year}.lock`);
}

async function sleep(ms: number): Promise<void> {
  await new Promise((resolve) => setTimeout(resolve, ms));
}

async function acquireSnapshotLock(year: string): Promise<boolean> {
  try {
    const handle = await open(snapshotLockPath(year), "wx");
    await handle.writeFile(String(Date.now()));
    await handle.close();
    return true;
  } catch {
    try {
      const raw = await readFile(snapshotLockPath(year), "utf8");
      const started = Number(raw) || 0;
      if (started && Date.now() - started > 30000) {
        await releaseSnapshotLock(year);
        return acquireSnapshotLock(year);
      }
    } catch {
      /* lock disappeared while waiting */
    }
    return false;
  }
}

async function releaseSnapshotLock(year: string): Promise<void> {
  await unlink(snapshotLockPath(year)).catch(() => {
    /* another request may already have cleared the lock */
  });
}

async function waitForLockedSnapshot(year: string): Promise<RoyaltySnapshot | null> {
  const started = Date.now();
  while (Date.now() - started < 25000) {
    const warm = await readWarmSnapshot(year);
    if (warm && snapshotAgeMs(warm) < SNAPSHOT_STALE_MS) return warm.snapshot;
    try {
      await readFile(snapshotLockPath(year));
    } catch {
      return null;
    }
    await sleep(150);
  }
  return null;
}

async function rememberSnapshot(year: string, snapshot: RoyaltySnapshot): Promise<void> {
  memorySnapshots.set(year, { snapshot, savedAt: Date.now() });
  await writeSnapshotDisk(year, snapshot);
}

async function writeSnapshotDisk(year: string, snapshot: RoyaltySnapshot): Promise<void> {
  try {
    await mkdir(tmpdir(), { recursive: true });
    await writeFile(snapshotDiskPath(year), JSON.stringify({ savedAt: Date.now(), snapshot }), "utf8");
  } catch {
    // Memory and Next cache are enough if the temp directory is unavailable.
  }
}

async function readSnapshotDisk(year: string): Promise<SnapshotMemory | null> {
  try {
    const raw = await readFile(snapshotDiskPath(year), "utf8");
    const parsed = JSON.parse(raw) as { savedAt?: number; snapshot?: RoyaltySnapshot };
    if (!parsed?.snapshot || !Array.isArray(parsed.snapshot.contracts)) return null;
    return { snapshot: parsed.snapshot, savedAt: Number(parsed.savedAt) || 0 };
  } catch {
    return null;
  }
}

function snapshotAgeMs(entry: SnapshotMemory | undefined | null): number {
  if (!entry) return Number.POSITIVE_INFINITY;
  return Date.now() - entry.savedAt;
}

async function readWarmSnapshot(year: string): Promise<SnapshotMemory | null> {
  const memory = memorySnapshots.get(year);
  if (memory) return memory;
  const disk = await readSnapshotDisk(year);
  if (disk) memorySnapshots.set(year, disk);
  return disk;
}

function refreshSnapshotInBackground(year: string): void {
  const run = () =>
    loadFreshSnapshot(year, false).catch(() => {
      /* keep the last good list if a refresh fails */
    });
  try {
    after(run);
  } catch {
    void run();
  }
}

async function loadFreshSnapshot(year: string, forceRefresh: boolean): Promise<RoyaltySnapshot> {
  const inflightKey = `${year}:${forceRefresh ? "fresh" : "cached"}`;
  const pending = inflightSnapshots.get(inflightKey);
  if (pending) return pending;

  let settle: (snapshot: RoyaltySnapshot) => void = () => {};
  let fail: (error: unknown) => void = () => {};
  const pendingLoad = new Promise<RoyaltySnapshot>((resolve, reject) => {
    settle = resolve;
    fail = reject;
  });
  inflightSnapshots.set(inflightKey, pendingLoad);

  try {
    if (!forceRefresh) {
      const locked = await acquireSnapshotLock(year);
      if (!locked) {
        const waited = await waitForLockedSnapshot(year);
        if (waited) {
          settle(waited);
          return waited;
        }
      }
    } else {
      await acquireSnapshotLock(year);
    }

    try {
      const snapshot = forceRefresh
        ? await fetchRoyaltySnapshot(year, true)
        : await readCachedSnapshot(year);
      await rememberSnapshot(year, snapshot);
      settle(snapshot);
      return snapshot;
    } finally {
      await releaseSnapshotLock(year);
    }
  } catch (error) {
    fail(error);
    throw error;
  } finally {
    inflightSnapshots.delete(inflightKey);
  }
}

export async function loadRoyaltySnapshot(fresh = false, year?: string): Promise<RoyaltySnapshot> {
  const key = year || String(new Date().getFullYear());
  if (fresh) {
    bustRoyaltyReportCache();
    return loadFreshSnapshot(key, true);
  }

  const warm = await readWarmSnapshot(key);
  if (warm && snapshotAgeMs(warm) < SNAPSHOT_STALE_MS) {
    if (snapshotAgeMs(warm) >= SNAPSHOT_REVALIDATE_SEC * 1000) {
      refreshSnapshotInBackground(key);
    }
    return warm.snapshot;
  }

  return loadFreshSnapshot(key, false);
}

/** Start the shared snapshot early so the royalties list does not wait on a cold sheet read. */
export async function warmRoyaltySnapshot(year?: string): Promise<void> {
  if (!royaltyReportConfigured()) return;
  try {
    await loadRoyaltySnapshot(false, year);
  } catch {
    // The list request will surface the same sheet error if the warm-up fails.
  }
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

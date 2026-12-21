import { filterRoyaltyRows, progressBy, rowFlags } from "@/lib/royalty-report";
import {
  loadRoyaltySnapshot,
  royaltyReportConfigured,
} from "@/lib/royalty-report-sheet";
import type { RoyaltyIssue, RoyaltyPublisherAccount, RoyaltyReportRow } from "@/lib/royalty-report";

export type RoyaltyPageUser = {
  email: string;
  name?: string | null;
  role: string;
  org: string;
};

export type RoyaltyPageData = {
  contracts: RoyaltyReportRow[];
  issues: RoyaltyIssue[];
  publishers: RoyaltyPublisherAccount[];
  source: string;
  error?: string | null;
  syncedAt?: string | null;
  writeEnabled?: boolean;
  canEdit?: boolean;
  user: RoyaltyPageUser;
  count: number;
  year?: string;
  reminder?: string;
  publishersProgress?: { key: string; total: number; missing: number; submitted: number; approved: number }[];
  rightsholdersProgress?: { key: string; total: number; missing: number; submitted: number; approved: number }[];
};

/**
 * Build the royalty payload for one signed-in user.
 * The shared snapshot may contain every publisher, but this function
 * returns only the rows that session is allowed to see.
 */
export async function loadRoyaltyPageData(
  user: RoyaltyPageUser,
  year: string,
  fresh = false
): Promise<RoyaltyPageData> {
  const role = user.role || "publisher";
  const publisherId = user.org || "";

  if (!royaltyReportConfigured()) {
    return {
      contracts: [],
      issues: [],
      publishers: [],
      source: "unconfigured",
      error: "ROYALTY_REPORT_SCRIPT_URL is not set",
      syncedAt: null,
      writeEnabled: false,
      canEdit: role === "admin" || role === "publisher",
      user,
      count: 0,
      year,
    };
  }

  const snapshot = await loadRoyaltySnapshot(fresh, year);
  const contracts = filterRoyaltyRows(snapshot.contracts, role, publisherId).map((row) => ({
    ...row,
    flags: rowFlags(row),
  }));
  const isAdmin = role === "admin";
  const scope = isAdmin
    ? snapshot.contracts.map((row) => ({ ...row, flags: rowFlags(row) }))
    : contracts;

  return {
    contracts,
    year: snapshot.year || year,
    reminder: isAdmin ? snapshot.reminder : "",
    publishersProgress: progressBy(scope, (row) => row.publisherName),
    rightsholdersProgress: isAdmin ? progressBy(scope, (row) => row.rightsHolder) : [],
    issues: isAdmin ? snapshot.issues : [],
    publishers: isAdmin ? snapshot.publishers : [],
    source: "google_sheets",
    error: null,
    syncedAt: snapshot.syncedAt,
    writeEnabled: true,
    canEdit: role === "admin" || role === "publisher",
    user,
    count: contracts.length,
  };
}

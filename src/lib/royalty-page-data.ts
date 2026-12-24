import {
  confirmedPublisherAccounts,
  confirmedRoyaltyIssues,
  confirmedRoyaltyRows,
  isConfirmedRoyaltyPublisher,
} from "@/lib/royalty-confirmed-publishers";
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
  const publisherAllowed = role === "admin" || isConfirmedRoyaltyPublisher(publisherId);

  if (!royaltyReportConfigured()) {
    return {
      contracts: [],
      issues: [],
      publishers: [],
      source: "unconfigured",
      error: "ROYALTY_REPORT_SCRIPT_URL is not set",
      syncedAt: null,
      writeEnabled: false,
      canEdit: publisherAllowed && (role === "admin" || role === "publisher"),
      user,
      count: 0,
      year,
    };
  }

  const snapshot = await loadRoyaltySnapshot(fresh, year);
  const confirmedContracts = confirmedRoyaltyRows(snapshot.contracts);
  const contracts = filterRoyaltyRows(confirmedContracts, role, publisherId).map((row) => ({
    ...row,
    flags: rowFlags(row),
  }));
  const isAdmin = role === "admin";
  const scope = isAdmin
    ? confirmedContracts.map((row) => ({ ...row, flags: rowFlags(row) }))
    : contracts;
  const publishers = isAdmin ? confirmedPublisherAccounts(snapshot.publishers) : [];

  return {
    contracts,
    year: snapshot.year || year,
    reminder: isAdmin ? snapshot.reminder : "",
    publishersProgress: progressBy(scope, (row) => row.publisherName),
    rightsholdersProgress: isAdmin ? progressBy(scope, (row) => row.rightsHolder) : [],
    issues: isAdmin
      ? confirmedRoyaltyIssues(snapshot.issues, snapshot.contracts, snapshot.publishers)
      : [],
    publishers,
    source: "google_sheets",
    error: publisherAllowed ? null : "This publisher is not on the confirmed royalty list.",
    syncedAt: snapshot.syncedAt,
    writeEnabled: publisherAllowed,
    canEdit: publisherAllowed && (role === "admin" || role === "publisher"),
    user,
    count: contracts.length,
  };
}

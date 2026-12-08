import { NextResponse } from "next/server";
import { auth } from "@/auth";
import { filterRoyaltyRows, progressBy, rowFlags } from "@/lib/royalty-report";
import {
  loadRoyaltySnapshot,
  royaltyReportConfigured,
} from "@/lib/royalty-report-sheet";

/**
 * Authenticated royalty list.
 * Publishers only receive rows whose publisher_id matches the session.
 */
export async function GET(req: Request) {
  const session = await auth();
  if (!session?.user?.email) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const role = session.user.role ?? "publisher";
  const publisherId = session.user.org ?? "";
  const params = new URL(req.url).searchParams;
  const fresh = params.get("fresh") === "1";
  const year = params.get("year") || String(new Date().getFullYear());

  if (!royaltyReportConfigured()) {
    return NextResponse.json(
      {
        contracts: [],
        issues: [],
        publishers: [],
        source: "unconfigured",
        error: "ROYALTY_REPORT_SCRIPT_URL is not set",
        syncedAt: null,
        writeEnabled: false,
        canEdit: role === "admin" || role === "publisher",
        user: {
          email: session.user.email,
          name: session.user.name,
          role,
          org: publisherId,
        },
        count: 0,
        year,
      },
      { headers: { "Cache-Control": "private, no-store" } }
    );
  }

  try {
    const snapshot = await loadRoyaltySnapshot(fresh, year);
    const contracts = filterRoyaltyRows(snapshot.contracts, role, publisherId).map((row) => ({
      ...row,
      flags: rowFlags(row),
    }));
    const isAdmin = role === "admin";
    const scope = isAdmin ? snapshot.contracts.map((row) => ({ ...row, flags: rowFlags(row) })) : contracts;
    return NextResponse.json(
      {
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
        user: {
          email: session.user.email,
          name: session.user.name,
          role,
          org: publisherId,
        },
        count: contracts.length,
      },
      { headers: { "Cache-Control": "private, max-age=0" } }
    );
  } catch (err) {
    const message = err instanceof Error ? err.message : "Sheet read failed";
    return NextResponse.json(
      {
        contracts: [],
        issues: [],
        publishers: [],
        source: "google_sheets",
        error: message,
        syncedAt: null,
        writeEnabled: false,
        canEdit: false,
        user: {
          email: session.user.email,
          name: session.user.name,
          role,
          org: publisherId,
        },
        count: 0,
      },
      { status: 502, headers: { "Cache-Control": "private, no-store" } }
    );
  }
}

import { NextResponse } from "next/server";
import { auth } from "@/auth";
import { loadRoyaltyPageData } from "@/lib/royalty-page-data";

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
  const user = {
    email: session.user.email,
    name: session.user.name,
    role,
    org: publisherId,
  };

  try {
    const body = await loadRoyaltyPageData(user, year, fresh);
    return NextResponse.json(body, {
      headers: { "Cache-Control": "private, no-store" },
    });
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
        user,
        count: 0,
      },
      { status: 502, headers: { "Cache-Control": "private, no-store" } }
    );
  }
}

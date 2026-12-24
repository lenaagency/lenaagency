import { randomBytes } from "crypto";
import { NextResponse } from "next/server";
import bcrypt from "bcryptjs";
import { auth } from "@/auth";
import { isConfirmedPublisherAccount } from "@/lib/royalty-confirmed-publishers";
import {
  loadRoyaltySnapshot,
  royaltyReportConfigured,
  setPublisherAccount,
} from "@/lib/royalty-report-sheet";

function password() {
  return randomBytes(9).toString("base64url");
}

function csvCell(value: string) {
  return `"${value.replace(/"/g, '""')}"`;
}

/**
 * Admin-only. Issues a login and random password for every active publisher
 * that does not have a login_id yet. The sheet stores only the bcrypt hash.
 * The plaintext passwords are in this response and are not stored.
 */
export async function POST() {
  const session = await auth();
  if (!session?.user?.email || session.user.role !== "admin") {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }
  if (!royaltyReportConfigured()) {
    return NextResponse.json(
      { error: "ROYALTY_REPORT_SCRIPT_URL is not set" },
      { status: 503 }
    );
  }

  const snapshot = await loadRoyaltySnapshot(true);
  const used = new Set(
    snapshot.publishers.map((item) => item.loginId.trim().toLowerCase()).filter(Boolean)
  );
  const targets = snapshot.publishers.filter(
    (item) =>
      isConfirmedPublisherAccount(item) &&
      item.active.trim().toUpperCase() !== "N" &&
      !item.loginId.trim()
  );
  const lines = ["publisher_id,name,login_id,password"];
  for (const publisher of targets) {
    let loginId = publisher.publisherId.trim().toLowerCase();
    let n = 1;
    while (used.has(loginId)) loginId = `${publisher.publisherId.trim().toLowerCase()}-${n++}`;
    used.add(loginId);
    const plain = password();
    const passwordHash = await bcrypt.hash(plain, 10);
    await setPublisherAccount({
      publisherId: publisher.publisherId,
      loginId,
      passwordHash,
      active: publisher.active.trim() || "Y",
    });
    lines.push(
      [publisher.publisherId, publisher.name, loginId, plain].map(csvCell).join(",")
    );
  }

  return new NextResponse(lines.join("\n"), {
    status: 200,
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": 'attachment; filename="publisher-logins-once.csv"',
      "Cache-Control": "private, no-store",
    },
  });
}

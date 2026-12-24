import { NextResponse } from "next/server";
import bcrypt from "bcryptjs";
import { auth } from "@/auth";
import { isConfirmedRoyaltyPublisher } from "@/lib/royalty-confirmed-publishers";
import {
  royaltyReportConfigured,
  setPublisherAccount,
} from "@/lib/royalty-report-sheet";

/**
 * Admin issues or resets a publisher login.
 * The password is bcrypt-hashed here and only the hash is sent to the sheet.
 */
export async function POST(req: Request) {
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

  const body = (await req.json().catch(() => null)) as {
    publisherId?: string;
    loginId?: string;
    password?: string;
    active?: string;
  } | null;
  const publisherId = String(body?.publisherId || "").trim();
  const loginId = String(body?.loginId || "").trim();
  const password = String(body?.password || "");
  const active = String(body?.active || "Y").trim() || "Y";
  if (!publisherId || !loginId || password.length < 8) {
    return NextResponse.json(
      { error: "publisherId, loginId, and a password of at least 8 characters are required" },
      { status: 400 }
    );
  }
  if (!isConfirmedRoyaltyPublisher(publisherId)) {
    return NextResponse.json(
      { error: "Publisher is not on the confirmed royalty list" },
      { status: 403 }
    );
  }

  const passwordHash = await bcrypt.hash(password, 10);
  try {
    await setPublisherAccount({ publisherId, loginId, passwordHash, active });
    return NextResponse.json({ ok: true, publisherId, loginId });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Account write failed";
    return NextResponse.json({ error: message }, { status: 502 });
  }
}

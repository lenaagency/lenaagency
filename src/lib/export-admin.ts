import { getToken } from "next-auth/jwt";
import type { NextRequest } from "next/server";

function requestIsHttps(req: NextRequest): boolean {
  const forwarded = req.headers.get("x-forwarded-proto");
  if (forwarded) return forwarded.split(",")[0]?.trim() === "https";
  return req.nextUrl.protocol === "https:";
}

function roleFromUnknown(value: unknown): string | undefined {
  return typeof value === "string" && value ? value : undefined;
}

/**
 * Middleware session.user.role is not always populated, even after a real login.
 * Read the Auth.js JWT as well so an admin session can open export pages.
 */
export async function requestHasAdminRole(
  req: NextRequest,
  sessionRole: unknown
): Promise<boolean> {
  if (roleFromUnknown(sessionRole) === "admin") return true;

  const secret = process.env.AUTH_SECRET ?? process.env.NEXTAUTH_SECRET;
  if (!secret) return false;

  const https = requestIsHttps(req);
  const attempts = [
    { secureCookie: https },
    { secureCookie: !https },
    {
      secureCookie: true,
      cookieName: "__Secure-authjs.session-token",
    },
    {
      secureCookie: false,
      cookieName: "authjs.session-token",
    },
  ];

  for (const attempt of attempts) {
    try {
      const token = await getToken({ req, secret, ...attempt });
      if (roleFromUnknown(token?.role) === "admin") return true;
    } catch {
      /* try the other session cookie name */
    }
  }

  return false;
}

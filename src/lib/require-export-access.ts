import { cookies } from "next/headers";
import { getToken } from "next-auth/jwt";
import { auth } from "@/auth";
import { EXPORT_ACCESS_COOKIE } from "@/lib/export-access";

function roleFromUnknown(value: unknown): string | undefined {
  return typeof value === "string" && value ? value : undefined;
}

async function sessionIsAdmin(): Promise<boolean> {
  const session = await auth();
  if (roleFromUnknown((session?.user as { role?: string } | undefined)?.role) === "admin") {
    return true;
  }

  const secret = process.env.AUTH_SECRET ?? process.env.NEXTAUTH_SECRET;
  if (!secret) return false;

  const jar = await cookies();
  const cookieHeader = jar
    .getAll()
    .map((cookie) => `${cookie.name}=${cookie.value}`)
    .join("; ");
  if (!cookieHeader) return false;

  const attempts = [
    { secureCookie: true, cookieName: "__Secure-authjs.session-token" },
    { secureCookie: false, cookieName: "authjs.session-token" },
    { secureCookie: true },
    { secureCookie: false },
  ];

  for (const attempt of attempts) {
    try {
      const token = await getToken({
        req: { headers: { cookie: cookieHeader } },
        secret,
        ...attempt,
      });
      if (roleFromUnknown(token?.role) === "admin") return true;
    } catch {
      /* try the other session cookie name */
    }
  }

  return false;
}

/** Newsletter cookie or admin session. Matches the /export page gate. */
export async function hasExportCatalogAccess(): Promise<boolean> {
  const jar = await cookies();
  if (jar.get(EXPORT_ACCESS_COOKIE)?.value === "1") return true;
  return sessionIsAdmin();
}

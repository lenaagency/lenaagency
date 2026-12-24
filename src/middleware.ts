import NextAuth from "next-auth";
import { authConfig } from "@/auth.config";
import { NextResponse, type NextFetchEvent, type NextRequest } from "next/server";
import { EXPORT_ACCESS_COOKIE } from "@/lib/export-access";
import { requestHasAdminRole } from "@/lib/export-admin";
import { isKoreanPath, localizeHref, stripLocale } from "@/lib/locale-path";

const { auth } = NextAuth(authConfig);

function withPath(req: NextRequest) {
  const requestHeaders = new Headers(req.headers);
  requestHeaders.set("x-lena-path", req.nextUrl.pathname);
  return NextResponse.next({ request: { headers: requestHeaders } });
}

const authMiddleware = auth(async (req) => {
  const isLoggedIn = !!req.auth;
  const isAdmin = await requestHasAdminRole(
    req,
    (req.auth?.user as { role?: string } | undefined)?.role
  );
  const path = req.nextUrl.pathname;
  const bare = stripLocale(path);
  const lang = isKoreanPath(path) ? "ko" : "en";

  if (
    !isAdmin &&
    (bare === "/export" || bare.startsWith("/export/"))
  ) {
    const subscribed = req.cookies.get(EXPORT_ACCESS_COOKIE)?.value === "1";
    if (!subscribed) {
      const dest = new URL(localizeHref("/newsletter", "en"), req.nextUrl.origin);
      dest.searchParams.set("next", path + req.nextUrl.search);
      return NextResponse.redirect(dest);
    }
  }

  if (bare.startsWith("/royalties") && !isLoggedIn) {
    const login = new URL(localizeHref("/login", lang), req.nextUrl.origin);
    login.searchParams.set("callbackUrl", path + req.nextUrl.search);
    return NextResponse.redirect(login);
  }

  return withPath(req);
});

/**
 * /en and /en/* were the old English paths; they now live at the root.
 * ?lang=en / ?lang=ko still select a language.
 * Unprefixed paths are the English site, so they are not sent to /kr.
 */
function redirectLegacyLocale(req: NextRequest): NextResponse | null {
  const url = req.nextUrl.clone();
  const originalPath = url.pathname;
  let path = originalPath;
  let changed = false;

  if (path === "/en" || path.startsWith("/en/")) {
    path = stripLocale(path);
    changed = true;
  }

  const q = url.searchParams.get("lang");
  if (q === "en" || q === "ko") {
    path = localizeHref(stripLocale(path), q === "ko" ? "ko" : "en");
    url.searchParams.delete("lang");
    const next = url.searchParams.get("next");
    if (next && next.startsWith("/")) {
      url.searchParams.set("next", localizeHref(next, q === "ko" ? "ko" : "en"));
    }
    changed = true;
  }

  if (!changed) return null;
  url.pathname = path;
  if (url.pathname === originalPath && url.search === req.nextUrl.search) return null;
  return NextResponse.redirect(url, 308);
}

export default function middleware(req: NextRequest, event: NextFetchEvent) {
  const legacy = redirectLegacyLocale(req);
  if (legacy) return legacy;

  const bare = stripLocale(req.nextUrl.pathname);
  const gated =
    bare.startsWith("/royalties") ||
    bare === "/export" ||
    bare.startsWith("/export/");
  if (gated) {
    const handle = authMiddleware as unknown as (
      request: NextRequest,
      ev: NextFetchEvent
    ) => ReturnType<typeof NextResponse.next>;
    return handle(req, event);
  }
  return withPath(req);
}

export const config = {
  matcher: ["/((?!api|_next/static|_next/image|favicon.ico|.*\\..*).*)"],
};

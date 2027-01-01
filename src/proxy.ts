import { NextResponse, type NextRequest } from "next/server";
import { SESSION_COOKIE, verifySession } from "@/lib/session";

/**
 * Optimistic route protection (Next.js 16 "proxy", formerly middleware).
 * Pages and API handlers still re-verify the session against the database and
 * enforce tenant ownership server-side.
 */
export async function proxy(request: NextRequest) {
  const { pathname, search } = request.nextUrl;
  const adminId = await verifySession(request.cookies.get(SESSION_COOKIE)?.value);

  if (adminId) return NextResponse.next();

  if (pathname.startsWith("/api/admin")) {
    return NextResponse.json({ error: "Please sign in to continue" }, { status: 401 });
  }

  const url = request.nextUrl.clone();
  url.pathname = "/login";
  url.search = `?next=${encodeURIComponent(pathname + search)}`;
  return NextResponse.redirect(url);
}

export const config = {
  matcher: ["/dashboard/:path*", "/api/admin/:path*"],
};

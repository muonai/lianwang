import { NextResponse, type NextRequest } from "next/server";

const COOKIE = "__session";
const SESSION_DAYS = 90;

/**
 * Two small jobs on every page request:
 * - tell the page which path was asked for, so a visitor who has to sign in
 *   first can be sent back to exactly that page afterwards;
 * - renew the sign-in cookie, so people who keep visiting are never asked again.
 */
export function middleware(req: NextRequest) {
  const headers = new Headers(req.headers);
  headers.set("x-pathname", req.nextUrl.pathname + req.nextUrl.search);
  const res = NextResponse.next({ request: { headers } });
  const token = req.cookies.get(COOKIE)?.value;
  if (token && req.method === "GET") {
    res.cookies.set(COOKIE, token, {
      httpOnly: true,
      sameSite: "lax",
      secure: process.env.BASE_URL_SCHEME === "https",
      path: "/",
      maxAge: SESSION_DAYS * 86400,
      ...(process.env.COOKIE_DOMAIN ? { domain: process.env.COOKIE_DOMAIN } : {}),
    });
  }
  return res;
}

export const config = { matcher: ["/((?!_next/|files/|seed/|api/|favicon).*)"] };

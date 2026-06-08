import { NextRequest, NextResponse } from 'next/server';
import { clearAuthCookie, getSessionCookie, readSessionToken } from '@/lib/auth/session';

// Next.js 16 renamed the Middleware convention to Proxy. This file replaces the
// former middleware.ts (same request/response API, same `config` matcher).
const HSTS_VALUE = 'max-age=63072000; includeSubDomains; preload';
const protectedPagePatterns = [
  /^\/dashboard(?:\/.*)?$/,
  /^\/settings(?:\/.*)?$/,
  /^\/bookmarks(?:\/.*)?$/,
  /^\/notifications(?:\/.*)?$/,
  /^\/create(?:\/.*)?$/,
  /^\/stories\/[^/]+\/contribute(?:\/.*)?$/,
];

function isProtectedPage(pathname: string) {
  return protectedPagePatterns.some((pattern) => pattern.test(pathname));
}

async function ensureAuthenticated(req: NextRequest) {
  const token = getSessionCookie(req);
  const session = await readSessionToken(token);
  if (session) {
    return null;
  }

  const loginUrl = new URL('/login', req.url);
  const nextPath = `${req.nextUrl.pathname}${req.nextUrl.search}`;
  if (nextPath && nextPath !== '/login') {
    loginUrl.searchParams.set('next', nextPath);
  }

  const redirect = NextResponse.redirect(loginUrl, 307);
  if (token) {
    clearAuthCookie(redirect);
  }
  return redirect;
}

export default async function proxy(req: NextRequest) {
  if (isProtectedPage(req.nextUrl.pathname)) {
    const redirect = await ensureAuthenticated(req);
    if (redirect) {
      return redirect;
    }
  }

  const host = (req.headers.get("host") || "").toLowerCase().split(":")[0];
  const proto = req.headers.get("x-forwarded-proto") || "https";

  if (host === "kostry.in") {
    const url = new URL(req.url);
    url.protocol = `${proto}:`;
    url.host = "www.kostry.in";
    const redirect = NextResponse.redirect(url, 308);
    if (process.env.NODE_ENV === "production") {
      redirect.headers.set("Strict-Transport-Security", HSTS_VALUE);
    }
    return redirect;
  }

  const response = NextResponse.next();
  if (process.env.NODE_ENV === "production") {
    response.headers.set("Strict-Transport-Security", HSTS_VALUE);
  }
  return response;
}

export const config = {
  matcher: [
    // Skip Next.js internals and all static files, unless found in search params
    "/((?!_next|[^?]*\\.(?:html?|css|js(?!on)|jpe?g|webp|png|gif|svg|ttf|woff2?|ico|csv|docx?|xlsx?|zip|webmanifest)).*)",
    // Always run for API routes
    "/(api|trpc)(.*)",
  ],
};

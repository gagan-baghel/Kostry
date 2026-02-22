import { clerkMiddleware, createRouteMatcher } from "@clerk/nextjs/server";
import { NextResponse } from "next/server";

const HSTS_VALUE = "max-age=63072000; includeSubDomains; preload";
const isProtectedPage = createRouteMatcher([
  "/dashboard(.*)",
  "/settings(.*)",
  "/bookmarks(.*)",
  "/notifications(.*)",
  "/create(.*)",
  "/stories/(.*)/contribute(.*)",
]);

export default clerkMiddleware(async (auth, req) => {
  if (!req) {
    return NextResponse.next();
  }
  if (isProtectedPage(req)) {
    await auth.protect();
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
});

export const config = {
  matcher: [
    // Skip Next.js internals and all static files, unless found in search params
    "/((?!_next|[^?]*\\.(?:html?|css|js(?!on)|jpe?g|webp|png|gif|svg|ttf|woff2?|ico|csv|docx?|xlsx?|zip|webmanifest)).*)",
    // Always run for API routes
    "/(api|trpc)(.*)",
  ],
};

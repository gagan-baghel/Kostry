import { clerkMiddleware } from "@clerk/nextjs/server";
import { NextResponse } from "next/server";

const HSTS_VALUE = "max-age=63072000; includeSubDomains; preload";

export default clerkMiddleware((auth, req) => {
  if (!req) {
    return NextResponse.next();
  }
  const host = req.headers.get("host") || "";
  const proto = req.headers.get("x-forwarded-proto") || "https";

  if (host === "kostry.in") {
    const url = new URL(req.url);
    url.protocol = `${proto}:`;
    url.host = "www.kostry.in";
    const redirect = NextResponse.redirect(url, 308);
    redirect.headers.set("Strict-Transport-Security", HSTS_VALUE);
    return redirect;
  }

  const response = NextResponse.next();
  response.headers.set("Strict-Transport-Security", HSTS_VALUE);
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

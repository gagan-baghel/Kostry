import { NextRequest, NextResponse, type NextFetchEvent } from 'next/server';
import { clearAuthCookie, getSessionCookie, readSessionState, syncAuthHint } from '@/lib/auth/session';
import { identifyCrawler, recordCrawlerVisit } from '@/lib/seo/crawler-analytics';
import { mutationGuard } from '@/lib/api/request-security';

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
    /^\/stories\/[^/]+\/chapters\/[^/]+\/edit(?:\/.*)?$/,
];

function isProtectedPage(pathname: string) {
    return protectedPagePatterns.some((pattern) => pattern.test(pathname));
}

function loginRedirect(req: NextRequest) {
    const loginUrl = new URL('/login', req.url);
    const nextPath = `${req.nextUrl.pathname}${req.nextUrl.search}`;
    if (nextPath && nextPath !== '/login') {
        loginUrl.searchParams.set('next', nextPath);
    }
    const redirect = NextResponse.redirect(loginUrl, 307);
    if (getSessionCookie(req)) clearAuthCookie(redirect);
    return redirect;
}

export default async function proxy(req: NextRequest, event: NextFetchEvent) {
    if (req.nextUrl.pathname.startsWith('/api/')) {
        return mutationGuard(req) ?? NextResponse.next();
    }
    // Record AI crawler traffic before anything else, so a hit is counted even
    // when the request ends in a redirect. `waitUntil` keeps the write off the
    // response path — observability must never add latency to a crawl, since
    // slow responses are exactly what shrinks crawl budget.
    const crawler = identifyCrawler(req.headers.get('user-agent'));
    if (crawler) {
        event.waitUntil(recordCrawlerVisit(crawler, req.nextUrl.pathname));
    }

    // Read once per page request; drives both the protected-page guard and the
    // sign-in hint the page's first paint is based on.
    const session = await readSessionState(req);
    if (isProtectedPage(req.nextUrl.pathname) && session !== 'valid') {
        return loginRedirect(req);
    }

    const host = (req.headers.get('host') || '').toLowerCase().split(':')[0];
    const proto = req.headers.get('x-forwarded-proto') || 'https';

    if (host === 'kostry.in') {
        const url = new URL(req.url);
        url.protocol = `${proto}:`;
        url.host = 'www.kostry.in';
        const redirect = NextResponse.redirect(url, 308);
        if (process.env.NODE_ENV === 'production') {
            redirect.headers.set('Strict-Transport-Security', HSTS_VALUE);
        }
        return redirect;
    }

    const response = NextResponse.next();
    if (process.env.NODE_ENV === 'production') {
        response.headers.set('Strict-Transport-Security', HSTS_VALUE);
    }
    syncAuthHint(req, response, session);
    return response;
}

export const config = {
    matcher: [
        '/api/:path*',
        '/((?!_next|api/|[^?]*\\.(?:html?|css|js(?!on)|jpe?g|webp|png|gif|svg|ttf|woff2?|ico|csv|docx?|xlsx?|zip|webmanifest)).*)',
    ],
};

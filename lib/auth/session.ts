import { NextRequest, NextResponse } from 'next/server';
import { AuthTokenPayload, signAuthToken, verifyAuthToken } from '@/lib/auth/token';

export const AUTH_COOKIE_NAME = 'kostry_session';
/**
 * Readable, non-secret mirror of "a session cookie exists". The session cookie
 * is httpOnly and pages are cached for everyone, so without this the browser
 * cannot tell signed-in from signed-out until /api/auth/me answers, and every
 * load painted the signed-out UI first. A script in app/layout.tsx reads it
 * before first paint. It grants nothing: every request is still authorized by
 * the session cookie alone.
 */
export const AUTH_HINT_COOKIE_NAME = 'kostry_signed_in';
export const AUTH_SESSION_MAX_AGE_SECONDS = 60 * 60 * 24 * 7;

function isProduction() {
    return process.env.NODE_ENV === 'production';
}

export async function createSessionToken(userId: string, tokenVersion = 0) {
    const now = Math.floor(Date.now() / 1000);
    const payload: AuthTokenPayload = {
        sub: userId,
        iat: now,
        exp: now + AUTH_SESSION_MAX_AGE_SECONDS,
        v: tokenVersion,
    };

    return signAuthToken(payload);
}

/**
 * A token is current only if its generation matches the user's. Missing `v` is
 * generation 0 — tokens minted before revocation existed stay valid until the
 * first bump, which then invalidates them along with everything else.
 */
export function isSessionGenerationCurrent(session: { v?: number } | null, user: { tokenVersion?: number } | null) {
    if (!session || !user) return false;
    return (session.v ?? 0) === (user.tokenVersion ?? 0);
}

export async function readSessionToken(token?: string | null) {
    if (!token) {
        return null;
    }

    return verifyAuthToken(token);
}

export function getSessionCookie(request: NextRequest) {
    return request.cookies.get(AUTH_COOKIE_NAME)?.value || null;
}

/**
 * 'lax', not 'strict'. Under 'strict' the cookie is withheld on the FIRST
 * navigation that arrives from another site — a shared story link, a Google
 * result, a link in a DM. The reader lands logged-out on the page the whole
 * product is built around sharing, and only appears signed in after a second
 * click or a refresh.
 *
 * 'lax' still sends the cookie only on top-level *safe* navigations: a
 * cross-site fetch/XHR/form POST gets nothing. Every mutating endpoint here is
 * POST/PUT/DELETE (a GET only ever logs what the For You feed served), so this
 * keeps CSRF protection. It is one of two layers: proxy.ts also rejects every
 * cross-origin API write (lib/api/request-security.ts). There is no token.
 */
const SAME_SITE = 'lax' as const;

export function setAuthCookie(response: NextResponse, token: string) {
    response.cookies.set({
        name: AUTH_COOKIE_NAME,
        value: token,
        httpOnly: true,
        sameSite: SAME_SITE,
        secure: isProduction(),
        path: '/',
        maxAge: AUTH_SESSION_MAX_AGE_SECONDS,
    });
    setAuthHint(response, true);
}

export function setAuthHint(response: NextResponse, signedIn: boolean) {
    response.cookies.set({
        name: AUTH_HINT_COOKIE_NAME,
        value: signedIn ? '1' : '',
        httpOnly: false,
        sameSite: SAME_SITE,
        secure: isProduction(),
        path: '/',
        maxAge: signedIn ? AUTH_SESSION_MAX_AGE_SECONDS : 0,
    });
}

export function clearAuthCookie(response: NextResponse) {
    response.cookies.set({
        name: AUTH_COOKIE_NAME,
        value: '',
        httpOnly: true,
        sameSite: SAME_SITE,
        secure: isProduction(),
        path: '/',
        maxAge: 0,
    });
    setAuthHint(response, false);
}

export type SessionState = 'valid' | 'none' | 'invalid' | 'unknown';

/**
 * What the session cookie on this request amounts to, from the token alone
 * (signature and expiry, no database): `invalid` is a cookie that is expired or
 * tampered with; `unknown` means it could not be checked (signing secret not
 * configured), in which case callers should change nothing.
 */
export async function readSessionState(request: NextRequest): Promise<SessionState> {
    const token = getSessionCookie(request);
    if (!token) return 'none';
    try {
        return (await readSessionToken(token)) ? 'valid' : 'invalid';
    } catch {
        return 'unknown';
    }
}

/**
 * Make the sign-in hint on `response` agree with the session, so the very
 * first paint of the page is right. Set-Cookie is applied before the page's
 * pre-paint script runs, so a missing, expired or leftover hint is corrected in
 * the same response instead of flashing the wrong UI until /api/auth/me answers.
 * Only writes when something is wrong, so a correct request gets no Set-Cookie.
 */
export function syncAuthHint(request: NextRequest, response: NextResponse, state: SessionState) {
    if (state === 'unknown') return;
    if (state === 'invalid') {
        // A dead session cookie only causes failed requests; drop it with its hint.
        clearAuthCookie(response);
        return;
    }
    const signedIn = state === 'valid';
    const hinted = request.cookies.get(AUTH_HINT_COOKIE_NAME)?.value === '1';
    if (hinted !== signedIn) setAuthHint(response, signedIn);
}

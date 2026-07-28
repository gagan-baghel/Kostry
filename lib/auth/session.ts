import { NextRequest, NextResponse } from 'next/server';
import { AuthTokenPayload, signAuthToken, verifyAuthToken } from '@/lib/auth/token';

export const AUTH_COOKIE_NAME = 'kostry_session';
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
export function isSessionGenerationCurrent(
    session: { v?: number } | null,
    user: { tokenVersion?: number } | null
) {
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
 * cross-site fetch/XHR/form POST gets nothing. Since every mutating endpoint
 * here is POST/DELETE (verified: likes, bookmarks, reads, comments, chapters)
 * and no GET mutates, this keeps the same CSRF protection — which matters,
 * because SameSite is the app's only CSRF defense (there is no token).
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
}

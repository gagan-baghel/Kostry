import crypto from 'crypto';
import { NextRequest, NextResponse } from 'next/server';

export const CSRF_COOKIE_NAME = 'kostry_csrf';

export function generateCsrfToken(): string {
    return crypto.randomBytes(32).toString('base64url');
}

export function getCsrfCookieMaxAgeSeconds(): number {
    return 60 * 60 * 24 * 7; // 7 days
}

export function setCsrfCookie(response: NextResponse, token: string) {
    response.cookies.set(CSRF_COOKIE_NAME, token, {
        httpOnly: false,
        sameSite: 'lax',
        secure: process.env.NODE_ENV === 'production',
        path: '/',
        maxAge: getCsrfCookieMaxAgeSeconds(),
    });
}

export function getCsrfTokenFromRequest(request: NextRequest): string | null {
    return request.cookies.get(CSRF_COOKIE_NAME)?.value || null;
}

export function getCsrfHeaderToken(request: NextRequest): string | null {
    return request.headers.get('x-csrf-token');
}

export function isStateChanging(method: string): boolean {
    return !['GET', 'HEAD', 'OPTIONS'].includes(method.toUpperCase());
}

export function csrfGuard(request: NextRequest): NextResponse | null {
    if (!isStateChanging(request.method)) {
        return null;
    }

    const hasAuthCookie = !!request.cookies.get('kostry_token')?.value;
    if (!hasAuthCookie) {
        return null;
    }

    const cookieToken = getCsrfTokenFromRequest(request);
    const headerToken = getCsrfHeaderToken(request);

    if (!cookieToken || !headerToken || cookieToken !== headerToken) {
        return NextResponse.json(
            { error: 'Invalid CSRF token' },
            { status: 403 }
        );
    }

    return null;
}

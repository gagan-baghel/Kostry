import { NextRequest, NextResponse } from 'next/server';
import { AuthTokenPayload, signAuthToken, verifyAuthToken } from '@/lib/auth/token';

export const AUTH_COOKIE_NAME = 'kostry_session';
export const AUTH_SESSION_MAX_AGE_SECONDS = 60 * 60 * 24 * 7;

function isProduction() {
    return process.env.NODE_ENV === 'production';
}

export async function createSessionToken(userId: string) {
    const now = Math.floor(Date.now() / 1000);
    const payload: AuthTokenPayload = {
        sub: userId,
        iat: now,
        exp: now + AUTH_SESSION_MAX_AGE_SECONDS,
    };

    return signAuthToken(payload);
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

export function setAuthCookie(response: NextResponse, token: string) {
    response.cookies.set({
        name: AUTH_COOKIE_NAME,
        value: token,
        httpOnly: true,
        sameSite: 'strict',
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
        sameSite: 'strict',
        secure: isProduction(),
        path: '/',
        maxAge: 0,
    });
}

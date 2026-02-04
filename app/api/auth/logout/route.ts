// File: app/api/auth/logout/route.ts
// Purpose: Clears the authentication cookie to log out the user.

import { NextRequest, NextResponse } from 'next/server';
import { csrfGuard } from '@/lib/csrf';

export async function POST(request: NextRequest) {
    const csrfError = csrfGuard(request);
    if (csrfError) return csrfError;

    const response = NextResponse.json({ message: 'Logged out' });
    response.cookies.set('kostry_token', '', {
        httpOnly: true,
        sameSite: 'lax',
        secure: process.env.NODE_ENV === 'production',
        path: '/',
        maxAge: 0,
    });
    response.cookies.set('kostry_csrf', '', {
        httpOnly: false,
        sameSite: 'lax',
        secure: process.env.NODE_ENV === 'production',
        path: '/',
        maxAge: 0,
    });
    return response;
}

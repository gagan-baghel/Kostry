// File: app/api/auth/logout/route.ts
// Purpose: POST signs the user out everywhere: revokes the session generation, then clears this browser's cookie.

import { NextRequest, NextResponse } from 'next/server';
import connectDB from '@/lib/mongodb';
import { clearAuthCookie, getSessionCookie, readSessionToken } from '@/lib/auth/session';
import { mutationGuard } from '@/lib/api/request-security';
import { revokeSessionGeneration } from '@/lib/services/AccountService';
import { log } from '@/lib/log';

export async function POST(request: NextRequest) {
    const rejected = mutationGuard(request);
    if (rejected) return rejected;

    // Clearing the cookie only disarms THIS browser; bumping the generation is
    // what actually revokes the token.
    try {
        const session = await readSessionToken(getSessionCookie(request));
        if (session?.sub) {
            await connectDB();
            await revokeSessionGeneration(session.sub, session.v ?? 0);
        }
    } catch (error) {
        log.error('auth.logout_revoke_failed', { error });
        return NextResponse.json({ error: 'Unable to revoke your session. Please retry.' }, { status: 503 });
    }

    const response = NextResponse.json({ message: 'Logged out successfully' });
    clearAuthCookie(response);
    return response;
}

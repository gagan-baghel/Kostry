import { NextRequest } from 'next/server';
import { HttpError } from '@/lib/api/transaction';
import { getSessionCookie, isSessionGenerationCurrent, readSessionToken } from '@/lib/auth/session';
import User from '@/lib/models/User';
import connectDB from '@/lib/mongodb';
import { isUserAccessBlocked } from '@/lib/utils/anonymization';

/** The signed-in user as loaded by `getAuthUser` (a lean User document). */
export type AuthUser = NonNullable<Awaited<ReturnType<typeof getUserFromSessionToken>>>;

/**
 * The user a session cookie value belongs to, or null.
 * SECURITY: current moderation state and session generation are read from the
 * DB every time, so a ban or a logout elsewhere takes effect on the next request.
 */
export async function getUserFromSessionToken(token: string | null | undefined) {
    const session = await readSessionToken(token);
    if (!session?.sub) {
        return null;
    }

    await connectDB();
    const user = await User.findById(session.sub).lean();
    if (!user) {
        return null;
    }
    // Revocation check. This is the single choke point every authenticated API
    // route already funnels through, so a logout elsewhere kills the session
    // here on the very next request — no per-route change needed.
    if (!isSessionGenerationCurrent(session, user)) {
        return null;
    }
    if (isUserAccessBlocked(user)) {
        return null;
    }
    return user;
}

/** The signed-in user for an API request, or null. */
export function getAuthUser(request: NextRequest) {
    return getUserFromSessionToken(getSessionCookie(request));
}

/** Like `getAuthUser`, but throws a 401 `HttpError` (mapped by `handleApiError`) when nobody is signed in. */
export async function requireAuthUser(request: NextRequest): Promise<AuthUser> {
    const user = await getAuthUser(request);
    if (!user) throw new HttpError(401, 'Authentication required');
    return user;
}

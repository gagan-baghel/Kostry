import { NextRequest } from 'next/server';
import { getSessionCookie, isSessionGenerationCurrent, readSessionToken } from '@/lib/auth/session';
import User from '@/lib/models/User';
import connectDB from '@/lib/mongodb';
import { isUserAccessBlocked } from '@/lib/utils/anonymization';

export interface AuthenticatedRequest extends NextRequest {
    userId?: string;
    user?: any;
}


/**
 * Helper to get authenticated user from request
 * SECURITY: We intentionally fetch current moderation state from DB every time.
 * This guarantees disabled/banned users are blocked immediately.
 */
export async function getAuthUser(request: NextRequest) {
    const session = await readSessionToken(getSessionCookie(request));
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

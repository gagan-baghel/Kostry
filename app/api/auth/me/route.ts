// File: app/api/auth/me/route.ts
// Purpose: GET returns the signed-in user; PUT updates their profile (and completes onboarding); DELETE deletes the account.
// Working: Every method authenticates through getAuthUser. DELETE scrubs the user record and revokes every session.
// Used by: AuthContext on every page load, the settings/onboarding form, and Settings → Delete account.

import { NextRequest, NextResponse } from 'next/server';
import { AUTH_HINT_COOKIE_NAME, clearAuthCookie, setAuthHint } from '@/lib/auth/session';
import { serializeAuthUser } from '@/lib/auth/user';
import { getAuthUser, requireAuthUser } from '@/lib/middleware/auth';
import connectDB from '@/lib/mongodb';
import { handleApiError } from '@/lib/api/handle-api-error';
import { readJsonObject } from '@/lib/api/read-json';
import { parseOrThrow, profileUpdateSchema } from '@/lib/api/schemas';
import { rateLimitGuard } from '@/lib/rate-limit';
import { revalidatePublicIdentity } from '@/lib/cache-tags';
import { deleteAccount, updateProfile } from '@/lib/services/AccountService';
import { countUnread } from '@/lib/services/NotificationService';

/** The nav badge shows "99+" beyond this. */
const UNREAD_BADGE_CAP = 99;

export async function GET(request: NextRequest) {
    try {
        // getAuthUser already returns null for blocked accounts, so a missing
        // user covers both "signed out" and "account unavailable".
        const user = await getAuthUser(request);
        if (!user) {
            const response = NextResponse.json({ error: 'Authentication required' }, { status: 401 });
            clearAuthCookie(response);
            return response;
        }

        // Rides along with the session check every page already makes, so the
        // nav badge costs no extra request.
        const unreadNotifications = await countUnread(user._id, UNREAD_BADGE_CAP);
        const response = NextResponse.json({ user: { ...serializeAuthUser(user), unreadNotifications } });
        // Sessions that began before the sign-in hint existed get it here, so
        // their next page load paints signed-in from the first frame.
        if (!request.cookies.get(AUTH_HINT_COOKIE_NAME)) setAuthHint(response, true);
        return response;
    } catch (error) {
        return handleApiError(error, 'Failed to get user');
    }
}

export async function PUT(request: NextRequest) {
    try {
        const limited = await rateLimitGuard(
            request,
            { key: 'profile:update', limit: 20, windowMs: 60_000 },
            'Too many profile updates. Please slow down.',
        );
        if (limited) return limited;

        const user = await requireAuthUser(request);
        const update = parseOrThrow(profileUpdateSchema, await readJsonObject(request));

        await connectDB();
        const saved = await updateProfile(user._id, update);
        revalidatePublicIdentity();

        return NextResponse.json({ user: serializeAuthUser(saved), message: 'Profile updated successfully' });
    } catch (error) {
        return handleApiError(error, 'Failed to update profile');
    }
}

export async function DELETE(request: NextRequest) {
    try {
        const limited = await rateLimitGuard(
            request,
            { key: 'account:delete', limit: 5, windowMs: 60_000 },
            'Too many requests. Please slow down.',
        );
        if (limited) return limited;

        const user = await requireAuthUser(request);
        await deleteAccount(user._id);

        revalidatePublicIdentity();
        const response = NextResponse.json({ message: 'Account deleted' });
        clearAuthCookie(response);
        return response;
    } catch (error) {
        return handleApiError(error, 'Failed to delete account');
    }
}

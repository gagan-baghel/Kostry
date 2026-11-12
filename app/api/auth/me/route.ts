import { readJsonObject } from '@/lib/api/read-json';
// File: app/api/auth/me/route.ts
// Purpose: GET returns the signed-in user; PUT updates their profile (and completes onboarding); DELETE deletes the account.
// Working: Every method authenticates through getAuthUser. DELETE scrubs the user record and revokes every session.
// Used by: AuthContext on every page load, the settings/onboarding form, and Settings → Delete account.

import { NextRequest, NextResponse } from 'next/server';
import { AUTH_HINT_COOKIE_NAME, clearAuthCookie, setAuthHint } from '@/lib/auth/session';
import { normalizeDob, serializeAuthUser } from '@/lib/auth/user';
import { getAuthUser } from '@/lib/middleware/auth';
import User from '@/lib/models/User';
import connectDB from '@/lib/mongodb';
import { handleApiError } from '@/lib/api/handle-api-error';
import { buildCaseInsensitiveUsernameRegex } from '@/lib/api/user-lookup';
import { normalizeOptionalString } from '@/lib/api/validation';
import { rateLimitGuard } from '@/lib/rate-limit';
import { isUserAccessBlocked } from '@/lib/utils/anonymization';
import { runInTransaction } from '@/lib/api/transaction';
import Bookmark from '@/lib/models/Bookmark';
import Follow from '@/lib/models/Follow';
import Notification from '@/lib/models/Notification';
import StoryInteraction from '@/lib/models/StoryInteraction';
import { revalidatePublicIdentity } from '@/lib/cache-tags';

export async function GET(_request: NextRequest) {
    try {
        const user = await getAuthUser(_request);
        if (!user) {
            const response = NextResponse.json(
                { error: 'Authentication required' },
                { status: 401 }
            );
            clearAuthCookie(response);
            return response;
        }

        if (isUserAccessBlocked(user)) {
            const response = NextResponse.json(
                { error: 'Account is unavailable' },
                { status: 403 }
            );
            clearAuthCookie(response);
            return response;
        }

        // Rides along with the session check every page already makes, so the
        // nav badge costs no extra request.
        const unreadNotifications = await Notification.countDocuments(
            { user: user._id, read: false },
            { limit: 99 }
        );
        const response = NextResponse.json({
            user: { ...serializeAuthUser(user), unreadNotifications },
        });
        // Sessions that began before the sign-in hint existed get it here, so
        // their next page load paints signed-in from the first frame.
        if (!_request.cookies.get(AUTH_HINT_COOKIE_NAME)) setAuthHint(response, true);
        return response;
    } catch (error: any) {
        console.error('Get user error:', error);
        return NextResponse.json(
            { error: 'Failed to get user' },
            { status: 500 }
        );
    }
}


export async function PUT(request: NextRequest) {
    try {
        const limited = await rateLimitGuard(
            request,
            { key: 'profile:update', limit: 20, windowMs: 60_000 },
            'Too many profile updates. Please slow down.'
        );
        if (limited) return limited;

        const user = await getAuthUser(request);

        if (!user) {
            return NextResponse.json(
                { error: 'Authentication required' },
                { status: 401 }
            );
        }

        const body = await readJsonObject(request);
        const { displayName, bio, location, website, username, dob } = body;

        if (displayName !== undefined && typeof displayName !== 'string') {
            return NextResponse.json(
                { error: 'Display name must be a string' },
                { status: 400 }
            );
        }
        if (username !== undefined && typeof username !== 'string') {
            return NextResponse.json(
                { error: 'Username must be a string' },
                { status: 400 }
            );
        }
        for (const [field, label] of [
            ['bio', 'Bio'],
            ['location', 'Location'],
            ['website', 'Website'],
        ] as const) {
            const value = body[field];
            if (value !== undefined && value !== null && typeof value !== 'string') {
                return NextResponse.json(
                    { error: `${label} must be a string` },
                    { status: 400 }
                );
            }
        }

        // Validation
        if (displayName && displayName.length > 50) {
            return NextResponse.json(
                { error: 'Display name must be less than 50 characters' },
                { status: 400 }
            );
        }

        if (bio && bio.length > 500) {
            return NextResponse.json(
                { error: 'Bio must be less than 500 characters' },
                { status: 400 }
            );
        }
        if (typeof body.location === 'string' && body.location.trim().length > 100) {
            return NextResponse.json(
                { error: 'Location must be 100 characters or fewer' },
                { status: 400 }
            );
        }
        if (typeof body.website === 'string' && body.website.trim().length > 200) {
            return NextResponse.json(
                { error: 'Website must be 200 characters or fewer' },
                { status: 400 }
            );
        }
        if (username && (username.length < 3 || username.length > 30)) {
            return NextResponse.json(
                { error: 'Username must be between 3 and 30 characters' },
                { status: 400 }
            );
        }

        const normalizedDob = normalizeDob(dob);
        if (normalizedDob.error) {
            return NextResponse.json(
                { error: normalizedDob.error },
                { status: 400 }
            );
        }
        const shouldUpdateDob = dob !== undefined;

        // Re-fetch user to get a Mongoose document (getAuthUser returns a lean object or cached object)
        await connectDB();
        const userDoc = await User.findById(user._id);

        if (!userDoc) {
            return NextResponse.json(
                { error: 'User not found' },
                { status: 404 }
            );
        }

        // Update fields
        if (displayName) userDoc.displayName = displayName;
        if (bio !== undefined) userDoc.bio = normalizeOptionalString(bio, { max: 500 });
        if (location !== undefined) userDoc.location = normalizeOptionalString(location, { max: 100 });
        if (website !== undefined) {
            // "example.com" is what people type; store it as a link that works.
            const site = normalizeOptionalString(website, { max: 200 });
            userDoc.website = site && !/^https?:\/\//i.test(site) ? `https://${site}` : site;
        }
        if (shouldUpdateDob) {
            userDoc.dob = normalizedDob.value ?? undefined;
        }
        if (username && username !== userDoc.username) {
            const existing = await User.findOne({
                _id: { $ne: userDoc._id },
                username: { $regex: buildCaseInsensitiveUsernameRegex(username) }
            }).select('_id').lean();
            if (existing) {
                return NextResponse.json(
                    { error: 'Username already taken' },
                    { status: 400 }
                );
            }
            userDoc.username = username;
        }
        if (userDoc.onboardingCompletedAt == null) {
            userDoc.onboardingCompletedAt = new Date();
        }

        await userDoc.save();
        revalidatePublicIdentity();

        return NextResponse.json({
            user: serializeAuthUser(userDoc),
            message: 'Profile updated successfully'
        });
    } catch (error: any) {
        console.error('Update user error:', error);
        return handleApiError(error, 'Failed to update profile');
    }
}

/**
 * Delete the signed-in account.
 *
 * The user document is scrubbed rather than removed: stories, chapters and
 * comments reference it, other writers' chapters build on those, and every
 * public read already renders a 'disabled' author as "Anonymous" (lib/utils/
 * anonymization.ts). So the personal data goes, the work stays, and nothing
 * that populates `author` ever sees a dangling reference.
 *
 * Google ID and email are cleared, so signing in again with the same Google
 * account creates a fresh account instead of resurrecting this one. Likes and
 * comment votes stay in the counts; they now point at a record with nothing
 * identifying left in it.
 */
export async function DELETE(request: NextRequest) {
    try {
        const limited = await rateLimitGuard(
            request,
            { key: 'account:delete', limit: 5, windowMs: 60_000 },
            'Too many requests. Please slow down.'
        );
        if (limited) return limited;

        const user = await getAuthUser(request);
        if (!user) {
            return NextResponse.json(
                { error: 'Authentication required' },
                { status: 401 }
            );
        }

        const id = user._id;
        await runInTransaction(async (session) => {
            await User.updateOne(
                { _id: id },
                {
                    $set: {
                        // Unique and schema-valid, and never shown: hidden
                        // authors render without a username.
                        username: `del_${id}`,
                        email: `${id}@deleted.invalid`,
                        displayName: 'Deleted user',
                        mutedAuthors: [],
                        achievements: [],
                        'moderation.status': 'disabled',
                        'moderation.loginBlocked': true,
                        'moderation.disabledAt': new Date(),
                        'moderation.disabledReason': 'account_deleted',
                        'moderation.anonymizationPolicy': 'PERMANENT',
                    },
                    $unset: { googleId: 1, dob: 1, bio: 1, avatar: 1, location: 1, website: 1 },
                    // Revokes every session on every device.
                    $inc: { tokenVersion: 1 },
                }
            ).session(session);
            await Bookmark.deleteMany({ user: id }).session(session);
            await StoryInteraction.deleteMany({ user: id }).session(session);
            await Follow.deleteMany({ $or: [{ follower: id }, { following: id }] }).session(session);
            // Their own inbox, plus "X started following you" in other people's,
            // the one notification that carries a name in its text.
            await Notification.deleteMany({
                $or: [{ user: id }, { type: 'new_follower', 'metadata.fromUserId': id }],
            }).session(session);
        });

        revalidatePublicIdentity();
        const response = NextResponse.json({ message: 'Account deleted' });
        clearAuthCookie(response);
        return response;
    } catch (error: any) {
        console.error('Delete account error:', error);
        return handleApiError(error, 'Failed to delete account');
    }
}

// The signed-in user's own account: profile edits and deletion.

import type { Types } from 'mongoose';
import User from '@/lib/models/User';
import Bookmark from '@/lib/models/Bookmark';
import Follow from '@/lib/models/Follow';
import Notification from '@/lib/models/Notification';
import StoryInteraction from '@/lib/models/StoryInteraction';
import { normalizeDob } from '@/lib/auth/user';
import { ensureUniqueUsername, type VerifiedGoogleUser } from '@/lib/auth/google';
import type { ProfileUpdate } from '@/lib/api/schemas';
import { HttpError, runInTransaction } from '@/lib/api/transaction';
import { buildCaseInsensitiveUsernameRegex } from '@/lib/api/user-lookup';
import { normalizeOptionalString } from '@/lib/api/validation';
import { safeExternalUrl } from '@/lib/utils/safe-url';

/** "example.com" is what people type; store it as a link that works. Anything that is not an http(s) URL is refused. */
function normalizeWebsite(value: string | null | undefined) {
    const site = normalizeOptionalString(value, { max: 200 });
    if (!site) return undefined;
    const url = safeExternalUrl(/^https?:\/\//i.test(site) ? site : `https://${site}`);
    if (!url || !new URL(url).hostname.includes('.')) throw new HttpError(400, 'Website must be a valid link');
    return url;
}

/** Applies a validated profile edit and completes onboarding. Returns the saved user document. */
export async function updateProfile(userId: Types.ObjectId, update: ProfileUpdate) {
    const dob = normalizeDob(update.dob);
    if (dob.error) throw new HttpError(400, dob.error);

    const user = await User.findById(userId);
    if (!user) throw new HttpError(404, 'User not found');

    if (update.displayName) user.displayName = update.displayName;
    if (update.bio !== undefined) user.bio = normalizeOptionalString(update.bio, { max: 500 });
    if (update.location !== undefined) user.location = normalizeOptionalString(update.location, { max: 100 });
    if (update.website !== undefined) user.website = normalizeWebsite(update.website);
    if (update.dob !== undefined) user.dob = dob.value ?? undefined;
    if (update.username && update.username !== user.username) {
        const taken = await User.exists({
            _id: { $ne: user._id },
            username: { $regex: buildCaseInsensitiveUsernameRegex(update.username) },
        });
        if (taken) throw new HttpError(400, 'Username already taken');
        user.username = update.username;
    }
    user.onboardingCompletedAt ??= new Date();

    await user.save();
    return user;
}

/**
 * Deletes an account by scrubbing the user document rather than removing it:
 * stories, chapters and comments reference it, other writers' chapters build
 * on those, and every public read already renders a 'disabled' author as
 * "Anonymous". So the personal data goes, the work stays, and nothing that
 * populates `author` ever sees a dangling reference.
 *
 * Google ID and email are cleared, so signing in again with the same Google
 * account creates a fresh account. Likes and comment votes stay in the counts;
 * they now point at a record with nothing identifying left in it.
 */
export function deleteAccount(id: Types.ObjectId) {
    return runInTransaction(async (session) => {
        await User.updateOne(
            { _id: id },
            {
                $set: {
                    // Unique and schema-valid, and never shown: hidden authors render without a username.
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
            },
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
}

/**
 * Revokes the session generation a token was minted with, so a copy captured
 * before logout (or a session open on another device) stops working at once
 * rather than for the rest of its 7-day expiry. Tokens without `v` are generation 0.
 */
export async function revokeSessionGeneration(userId: string, version = 0) {
    await User.updateOne(
        {
            _id: userId,
            ...(version === 0
                ? { $or: [{ tokenVersion: 0 }, { tokenVersion: { $exists: false } }] }
                : { tokenVersion: version }),
        },
        { $inc: { tokenVersion: 1 } },
    );
}

/**
 * The account for a verified Google identity: matched by Google id or email,
 * created on first sign-in. Fills in a missing Google id, avatar or display
 * name on an existing account. 409 when the email belongs to another Google id.
 */
export async function findOrCreateGoogleUser(googleUser: VerifiedGoogleUser) {
    const existing = await User.findOne({ $or: [{ googleId: googleUser.googleId }, { email: googleUser.email }] });
    if (!existing) {
        // From the display name, never the email: usernames are public URLs.
        const username = await ensureUniqueUsername(googleUser.displayName || 'reader');
        const user = await User.create({
            username,
            email: googleUser.email,
            googleId: googleUser.googleId,
            displayName: googleUser.displayName,
            avatar: googleUser.avatar,
            role: 'writer',
            achievements: [],
            onboardingCompletedAt: null,
        });
        return { user, wasCreated: true };
    }

    if (existing.googleId && existing.googleId !== googleUser.googleId) {
        throw new HttpError(409, 'This email is already linked to a different Google account.');
    }
    let changed = false;
    if (!existing.googleId) {
        existing.googleId = googleUser.googleId;
        changed = true;
    }
    if (!existing.avatar && googleUser.avatar) {
        existing.avatar = googleUser.avatar;
        changed = true;
    }
    if (!existing.displayName && googleUser.displayName) {
        existing.displayName = googleUser.displayName;
        changed = true;
    }
    if (changed) await existing.save();
    return { user: existing, wasCreated: false };
}

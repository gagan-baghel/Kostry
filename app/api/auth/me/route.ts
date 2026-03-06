// File: app/api/auth/me/route.ts
// Purpose: Returns the authenticated user's profile information.
// Working: Retrieves user from auth middleware and returns user data.
// Used by: Frontend components that need current user info (e.g., profile page).

import { NextRequest, NextResponse } from 'next/server';
import { auth, clerkClient } from '@clerk/nextjs/server';
import { getAuthUser } from '@/lib/middleware/auth';
import User from '@/lib/models/User';
import connectDB from '@/lib/mongodb';
import { handleApiError } from '@/lib/api/handle-api-error';
import { escapeRegExp } from '@/lib/api/validation';
import { checkRateLimit } from '@/lib/rate-limit';
import { calculateAgeFromDob, formatDobForInput, parseDobInput } from '@/lib/utils/age';
import { isUserAccessBlocked } from '@/lib/utils/anonymization';

function pickUsername(input: unknown): string | null {
    if (typeof input !== 'string') return null;
    const trimmed = input.trim();
    return trimmed.length >= 3 ? trimmed : null;
}

async function ensureUniqueUsername(base: string): Promise<string> {
    let candidate = base;
    let suffix = 0;
    while (await User.exists({ username: candidate })) {
        suffix += 1;
        candidate = `${base}${suffix}`;
    }
    return candidate;
}

export async function GET(_request: NextRequest) {
    try {
        const { isAuthenticated, userId } = await auth();
        if (!isAuthenticated || !userId) {
            return NextResponse.json(
                { error: 'Authentication required' },
                { status: 401 }
            );
        }

        await connectDB();
        let user = await User.findOne({ clerkUserId: userId });

        if (!user) {
            const client = await clerkClient();
            const clerkUser = await client.users.getUser(userId);
            const primaryEmail = clerkUser.emailAddresses.find(
                (email) => email.id === clerkUser.primaryEmailAddressId
            )?.emailAddress;
            const unsafe = (clerkUser.unsafeMetadata || {}) as Record<string, unknown>;
            const usernameFromMetadata = pickUsername(unsafe.username);
            const usernameFromClerk = pickUsername(clerkUser.username);
            const baseUsername =
                usernameFromMetadata ||
                usernameFromClerk ||
                `user${clerkUser.id.slice(-6)}`;
            const username = await ensureUniqueUsername(baseUsername);

            const displayName =
                (typeof unsafe.displayName === 'string' && unsafe.displayName.trim()) ||
                [clerkUser.firstName, clerkUser.lastName].filter(Boolean).join(' ') ||
                username;

            const dob = parseDobInput(unsafe.dob);

            user = await User.create({
                clerkUserId: clerkUser.id,
                username,
                email: primaryEmail || `${username}@example.com`,
                displayName,
                dob: dob || undefined,
                avatar: clerkUser.imageUrl || undefined,
                role: 'writer',
                achievements: [],
            });
        }

        if (isUserAccessBlocked(user)) {
            return NextResponse.json(
                { error: 'Account is unavailable' },
                { status: 403 }
            );
        }

        const response = NextResponse.json({
            user: {
                _id: user._id,
                id: user._id.toString(),
                username: user.username,
                email: user.email,
                displayName: user.displayName,
                role: user.role,
                visibility: user.visibility,
                dob: user.dob ? formatDobForInput(user.dob) : undefined,
                avatar: user.avatar,
                bio: user.bio,
                location: user.location,
                website: user.website,
                achievements: user.achievements || [],
            },
        });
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
        const rate = await checkRateLimit(request, {
            key: 'profile:update',
            limit: 20,
            windowMs: 60_000,
        });
        if (!rate.allowed) {
            const retryAfter = Math.max(1, Math.ceil((rate.resetAt - Date.now()) / 1000));
            return NextResponse.json(
                { error: 'Too many profile updates. Please slow down.' },
                { status: 429, headers: { 'Retry-After': String(retryAfter) } }
            );
        }

        const user = await getAuthUser(request);

        if (!user) {
            return NextResponse.json(
                { error: 'Authentication required' },
                { status: 401 }
            );
        }

        const body = await request.json();
        const { displayName, bio, location, website, username, dob } = body;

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
        if (username && (username.length < 3 || username.length > 30)) {
            return NextResponse.json(
                { error: 'Username must be between 3 and 30 characters' },
                { status: 400 }
            );
        }

        let normalizedDob: Date | null | undefined;
        let shouldUpdateDob = false;
        if (dob !== undefined) {
            shouldUpdateDob = true;
            if (dob === null || dob === '') {
                normalizedDob = null;
            } else {
                const parsed = parseDobInput(dob);
                if (!parsed) {
                    return NextResponse.json(
                        { error: 'Date of birth must be a valid date' },
                        { status: 400 }
                    );
                }
                const calculatedAge = calculateAgeFromDob(parsed);
                if (calculatedAge === null) {
                    return NextResponse.json(
                        { error: 'Date of birth must be a valid date' },
                        { status: 400 }
                    );
                }
                if (calculatedAge < 13 || calculatedAge > 120) {
                    return NextResponse.json(
                        { error: 'You must be between 13 and 120 years old' },
                        { status: 400 }
                    );
                }
                normalizedDob = parsed;
            }
        }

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
        if (bio !== undefined) userDoc.bio = bio;
        if (location !== undefined) userDoc.location = location;
        if (website !== undefined) userDoc.website = website;
        if (shouldUpdateDob) {
            userDoc.dob = normalizedDob ?? undefined;
        }
        if (username && username !== userDoc.username) {
            const existing = await User.findOne({
                _id: { $ne: userDoc._id },
                username: { $regex: new RegExp(`^${escapeRegExp(username)}$`, 'i') }
            }).select('_id').lean();
            if (existing) {
                return NextResponse.json(
                    { error: 'Username already taken' },
                    { status: 400 }
                );
            }
            userDoc.username = username;
        }

        await userDoc.save();

        return NextResponse.json({
            user: {
                _id: userDoc._id,
                id: userDoc._id.toString(),
                username: userDoc.username,
                email: userDoc.email,
                displayName: userDoc.displayName,
                role: userDoc.role,
                visibility: userDoc.visibility,
                dob: userDoc.dob ? formatDobForInput(userDoc.dob) : undefined,
                avatar: userDoc.avatar,
                bio: userDoc.bio,
                location: userDoc.location,
                website: userDoc.website,
                achievements: userDoc.achievements || [],
            },
            message: 'Profile updated successfully'
        });
    } catch (error: any) {
        console.error('Update user error:', error);
        return handleApiError(error, 'Failed to update profile');
    }
}

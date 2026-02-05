// File: app/api/auth/me/route.ts
// Purpose: Returns the authenticated user's profile information.
// Working: Retrieves user from auth middleware and returns user data.
// Used by: Frontend components that need current user info (e.g., profile page).

import { NextRequest, NextResponse } from 'next/server';
import { getAuthUser } from '@/lib/middleware/auth';
import { csrfGuard, generateCsrfToken, setCsrfCookie } from '@/lib/csrf';
import User from '@/lib/models/User';
import connectDB from '@/lib/mongodb';
import { handleApiError } from '@/lib/api/handle-api-error';

export async function GET(request: NextRequest) {
    try {
        const user = await getAuthUser(request);

        if (!user) {
            return NextResponse.json(
                { error: 'Authentication required' },
                { status: 401 }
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
                avatar: user.avatar,
                bio: user.bio,
                location: user.location,
                website: user.website,
                achievements: user.achievements || [],
            },
        });
        const existingCsrf = request.cookies.get('kostry_csrf')?.value;
        if (!existingCsrf) {
            setCsrfCookie(response, generateCsrfToken());
        }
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
        const csrfError = csrfGuard(request);
        if (csrfError) return csrfError;

        const user = await getAuthUser(request);

        if (!user) {
            return NextResponse.json(
                { error: 'Authentication required' },
                { status: 401 }
            );
        }

        const body = await request.json();
        const { displayName, bio, location, website } = body;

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

        await userDoc.save();

        return NextResponse.json({
            user: {
                _id: userDoc._id,
                id: userDoc._id.toString(),
                username: userDoc.username,
                email: userDoc.email,
                displayName: userDoc.displayName,
                role: userDoc.role,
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

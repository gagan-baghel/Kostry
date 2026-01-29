// File: app/api/auth/me/route.ts
// Purpose: Returns the authenticated user's profile information.
// Working: Retrieves user from auth middleware and returns user data.
// Used by: Frontend components that need current user info (e.g., profile page).

import { NextRequest, NextResponse } from 'next/server';
import { getAuthUser } from '@/lib/middleware/auth';

export async function GET(request: NextRequest) {
    try {
        const user = await getAuthUser(request);

        if (!user) {
            return NextResponse.json(
                { error: 'Authentication required' },
                { status: 401 }
            );
        }

        return NextResponse.json({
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

        // Update fields
        if (displayName) user.displayName = displayName;
        if (bio !== undefined) user.bio = bio;
        if (location !== undefined) user.location = location;
        if (website !== undefined) user.website = website;

        await user.save();

        return NextResponse.json({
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
            message: 'Profile updated successfully'
        });
    } catch (error: any) {
        console.error('Update user error:', error);
        return NextResponse.json(
            { error: 'Failed to update profile' },
            { status: 500 }
        );
    }
}

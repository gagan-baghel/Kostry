// File: app/api/users/[username]/route.ts
// Purpose: Retrieves a user's profile and activity stats.
// Working: Finds the user by username or ID, gathers their stories, chapters, and social stats, and determines follow status.
// Used by: Frontend user profile pages to display user information and engagement metrics.

import { NextRequest, NextResponse } from 'next/server';
import connectDB from '@/lib/mongodb';
import User from '@/lib/models/User';
import Story from '@/lib/models/Story';
import Chapter from '@/lib/models/Chapter';
import { getAuthUser } from '@/lib/middleware/auth';

// PERFORMANCE: Removed force-dynamic to enable caching optimizations

export async function GET(
    request: NextRequest,
    context: { params: Promise<{ username: string }> }
) {
    try {
        await connectDB();

        const params = await context.params;
        let { username } = params;
        username = decodeURIComponent(username).trim();

        let user: any = null;

        // 1. Try exact match
        user = await User.findOne({ username }).lean();

        // 2. Try case-insensitive regex
        if (!user) {
            user = await User.findOne({
                username: { $regex: new RegExp(`^${username}$`, 'i') }
            }).lean();
        }

        // 3. Try by ID if input is a valid ObjectId
        if (!user && username.match(/^[0-9a-fA-F]{24}$/)) {
            try {
                user = await User.findById(username).lean();
            } catch (e) {
                console.error('Find by ID error', e);
            }
        }

        if (!user) {
            return NextResponse.json(
                { error: 'User not found' },
                { status: 404 }
            );
        }

        // Get current authenticated user to determine follow status
        const currentUser = await getAuthUser(request);
        const currentUserId = currentUser?._id?.toString();

        // PERFORMANCE: Parallelize independent DB queries
        const [stories, chapters] = await Promise.all([
            Story.find({ author: user._id })
                .select('stats')
                .lean(),
            Chapter.find({ author: user._id })
                .select('branchType author stats')
                .lean()
        ]);

        // Calculate stats
        const stats = {
            storiesCreated: stories.length,
            chaptersWritten: chapters.length,
            totalLikes: stories.reduce((sum, story) => sum + (story.stats?.totalLikes || 0), 0) +
                chapters.reduce((sum, chapter) => sum + (chapter.stats?.likes || 0), 0),
            totalReads: stories.reduce((sum, story) => sum + (story.stats?.totalReads || 0), 0),
            branchesCreated: chapters.filter(ch => ch.branchType === 'fanfiction').length,
            canonicalContributions: chapters.filter(ch => ch.branchType === 'canonical' && ch.author.toString() !== user._id.toString()).length,
        };

        // Social stats
        const socialStats = {
            followers: user.followers?.length || 0,
            following: user.following?.length || 0,
        };

        // Determine if current user is following this profile
        const isFollowing = currentUserId
            ? user.followers?.some((id: any) => id.toString() === currentUserId) || false
            : false;

        // SECURITY: Determine if viewing own profile
        const isOwnProfile = currentUserId && currentUserId === user._id.toString();

        return NextResponse.json({
            user: {
                _id: user._id,
                username: user.username,
                displayName: user.displayName,
                email: isOwnProfile ? user.email : undefined, // SECURITY: Only expose email to owner
                role: user.role,
                bio: user.bio,
                avatar: user.avatar,
                location: user.location,
                website: user.website,
                achievements: user.achievements || [],
                stats,
                socialStats,
                createdAt: user.createdAt,
                followers: (user.followers || []).map((id: any) => id.toString()),
                following: (user.following || []).map((id: any) => id.toString()),
                isFollowing,
            },
        }, {
            headers: {
                // PERFORMANCE: Private cache (contains PII and user-specific state)
                'Cache-Control': 'private, max-age=60',
            },
        });
    } catch (error: any) {
        console.error('Get user profile error:', error);
        return NextResponse.json(
            { error: 'Failed to get user profile' },
            { status: 500 }
        );
    }
}

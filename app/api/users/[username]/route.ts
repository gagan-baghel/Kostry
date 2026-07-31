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
import Follow from '@/lib/models/Follow';
import { escapeRegExp } from '@/lib/api/validation';
import { handleApiError } from '@/lib/api/handle-api-error';
import { shouldHideUserFromPublic } from '@/lib/utils/anonymization';
import { rateLimitGuard } from '@/lib/rate-limit';

// PERFORMANCE: Removed force-dynamic to enable caching optimizations

export async function GET(
    request: NextRequest,
    context: { params: Promise<{ username: string }> }
) {
    try {
        const limited = await rateLimitGuard(
            request,
            { key: 'users:profile', limit: 120, windowMs: 60_000 },
            'Too many requests. Please slow down.'
        );
        if (limited) return limited;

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
                username: { $regex: new RegExp(`^${escapeRegExp(username)}$`, 'i') }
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

        if (shouldHideUserFromPublic(user)) {
            return NextResponse.json(
                { error: 'User not found' },
                { status: 404 }
            );
        }

        // Get current authenticated user to determine follow status
        const currentUser = await getAuthUser(request);
        const currentUserId = currentUser?._id?.toString();

        // PERFORMANCE: Use Aggregation instead of finding all documents
        // This avoids fetching thousands of documents into memory just to count them.
        const [storyStats, chapterStats, canonicalContributionStats] = await Promise.all([
            Story.aggregate([
                { $match: { author: user._id } },
                {
                    $group: {
                        _id: null,
                        count: { $sum: 1 },
                        totalLikes: { $sum: "$stats.totalLikes" },
                        totalReads: { $sum: "$stats.totalReads" }
                    }
                }
            ]),
            Chapter.aggregate([
                { $match: { author: user._id, isArchived: { $ne: true } } },
                {
                    $group: {
                        _id: null,
                        count: { $sum: 1 },
                        totalLikes: { $sum: "$stats.likes" },
                        branchesCreated: {
                            $sum: { $cond: [{ $eq: ["$branchType", "fanfiction"] }, 1, 0] }
                        }
                    }
                }
            ]),
            Chapter.aggregate([
                { $match: { author: user._id, branchType: 'canonical', isArchived: { $ne: true } } },
                {
                    $lookup: {
                        from: 'stories',
                        localField: 'story',
                        foreignField: '_id',
                        as: 'storyDoc',
                    }
                },
                { $unwind: '$storyDoc' },
                { $match: { $expr: { $ne: ['$storyDoc.author', '$author'] } } },
                { $count: 'count' }
            ])
        ]);

        const sStats = storyStats[0] || { count: 0, totalLikes: 0, totalReads: 0 };
        const cStats = chapterStats[0] || { count: 0, totalLikes: 0, branchesCreated: 0 };
        const canonicalContribs = canonicalContributionStats[0]?.count || 0;

        // Calculate stats
        const stats = {
            storiesCreated: sStats.count,
            chaptersWritten: cStats.count,
            totalLikes: (sStats.totalLikes || 0) + (cStats.totalLikes || 0),
            totalReads: sStats.totalReads || 0,
            branchesCreated: cStats.branchesCreated,
            canonicalContributions: canonicalContribs,
        };

        // Social stats
        const [followersCount, followingCount] = await Promise.all([
            Follow.countDocuments({ following: user._id }),
            Follow.countDocuments({ follower: user._id })
        ]);

        const socialStats = {
            followers: followersCount,
            following: followingCount,
        };

        // Determine if current user is following this profile
        const isFollowing = currentUserId
            ? !!(await Follow.exists({ follower: currentUserId, following: user._id }))
            : false;

        // SECURITY: Determine if viewing own profile
        const isOwnProfile = currentUserId && currentUserId === user._id.toString();

        // Remove large arrays from response for performance
        // The frontend only needs counts, not the full list of thousands of IDs.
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
                // followers: [], // REMOVED: Huge payload, not used by initial render
                // following: [], // REMOVED: Huge payload, not used by initial render
                isFollowing,
            },
        }, {
            headers: {
                // PERFORMANCE: Private cache (contains PII and user-specific state)
                'Cache-Control': 'private, no-store',
                'Vary': 'Cookie',
            },
        });
    } catch (error: unknown) {
        console.error('Get user profile error:', error);
        return handleApiError(error as any, 'Failed to get user profile');
    }
}

// File: app/api/likes/route.ts
// Purpose: Handles creating and deleting likes for chapters or stories, and updates like counts.
// Working: Validates authentication, toggles like status, updates stats on Like/Unlike, and returns status.
// Used by: Frontend like button components to like/unlike content.

import { NextRequest, NextResponse } from 'next/server';
import connectDB from '@/lib/mongodb';
import Like from '@/lib/models/Like';
import { getAuthUser } from '@/lib/middleware/auth';
import { EngagementService } from '@/lib/services/EngagementService';
import { handleApiError } from '@/lib/api/handle-api-error';
import { checkRateLimit } from '@/lib/rate-limit';

export async function POST(request: NextRequest) {
    try {
        const rate = await checkRateLimit(request, {
            key: 'likes:toggle',
            limit: 60,
            windowMs: 60_000,
        });
        if (!rate.allowed) {
            const retryAfter = Math.max(1, Math.ceil((rate.resetAt - Date.now()) / 1000));
            return NextResponse.json(
                { error: 'Too many like requests. Please slow down.' },
                { status: 429, headers: { 'Retry-After': String(retryAfter) } }
            );
        }

        await connectDB();

        const user = await getAuthUser(request);
        if (!user) {
            return NextResponse.json(
                { error: 'Authentication required' },
                { status: 401 }
            );
        }

        const body = await request.json();
        const { chapterId, storyId } = body;

        if (!chapterId && !storyId) {
            return NextResponse.json(
                { error: 'Chapter ID or Story ID is required' },
                { status: 400 }
            );
        }

        const targetType = chapterId ? 'Chapter' : 'Story';
        const targetId = chapterId || storyId;
        if (!targetId) {
            return NextResponse.json(
                { error: 'Chapter ID or Story ID is required' },
                { status: 400 }
            );
        }

        if (targetType === 'Chapter') {
            const chapter = await EngagementService.ensureChapterExists(targetId);
            if (!chapter) {
                return NextResponse.json(
                    { error: 'Chapter not found' },
                    { status: 404 }
                );
            }
        } else {
            const story = await EngagementService.ensureStoryExists(targetId);
            if (!story) {
                return NextResponse.json(
                    { error: 'Story not found' },
                    { status: 404 }
                );
            }
        }

        // Check if already liked (checking both formats to avoid duplicates)
        const existingLike = await Like.findOne({
            user: user._id,
            $or: [
                { targetType, target: targetId },
                { targetType: targetType.toLowerCase(), target: targetId },
                ...(chapterId ? [{ chapter: chapterId }] : [])
            ]
        });

        if (existingLike) {
            // Toggle behavior: Unlike if already liked
            await Like.findByIdAndDelete(existingLike._id);

            // Update stats (prevent negative counts)
            if (targetType === 'Chapter') {
                await EngagementService.incrementChapterLikes(targetId, -1);
            } else {
                await EngagementService.incrementStoryLikes(targetId, -1);
            }

            return NextResponse.json({
                message: 'Like removed successfully',
                liked: false,
            });
        }

        // Create like
        try {
            await Like.create({
                user: user._id,
                targetType,
                target: targetId,
                // For backward compatibility
                ...(chapterId && { chapter: chapterId }),
            });
        } catch (error: any) {
            // Handle race condition or legacy index collision
            if (error.code === 11000) {
                // Already exists, treat as success
                return NextResponse.json({
                    message: `${targetType.charAt(0).toUpperCase() + targetType.slice(1)} already liked`,
                    liked: true,
                });
            }
            throw error;
        }

        // Update stats
        if (targetType === 'Chapter') {
            await EngagementService.incrementChapterLikes(targetId, 1);
        } else {
            await EngagementService.incrementStoryLikes(targetId, 1);
        }

        return NextResponse.json({
            message: `${targetType.charAt(0).toUpperCase() + targetType.slice(1)} liked successfully`,
            liked: true,
        });
    } catch (error: any) {
        console.error('Like error:', error);
        return handleApiError(error, 'Failed to like content');
    }
}

export async function DELETE(request: NextRequest) {
    try {
        const rate = await checkRateLimit(request, {
            key: 'likes:toggle',
            limit: 60,
            windowMs: 60_000,
        });
        if (!rate.allowed) {
            const retryAfter = Math.max(1, Math.ceil((rate.resetAt - Date.now()) / 1000));
            return NextResponse.json(
                { error: 'Too many like requests. Please slow down.' },
                { status: 429, headers: { 'Retry-After': String(retryAfter) } }
            );
        }

        await connectDB();

        const user = await getAuthUser(request);
        if (!user) {
            return NextResponse.json(
                { error: 'Authentication required' },
                { status: 401 }
            );
        }

        const { searchParams } = new URL(request.url);
        const chapterId = searchParams.get('chapterId');
        const storyId = searchParams.get('storyId');

        if (!chapterId && !storyId) {
            return NextResponse.json(
                { error: 'Chapter ID or Story ID is required' },
                { status: 400 }
            );
        }

        const targetType = chapterId ? 'Chapter' : 'Story';
        const targetId = chapterId || storyId;
        if (!targetId) {
            return NextResponse.json(
                { error: 'Chapter ID or Story ID is required' },
                { status: 400 }
            );
        }

        if (targetType === 'Chapter') {
            const chapter = await EngagementService.ensureChapterExists(targetId);
            if (!chapter) {
                return NextResponse.json(
                    { error: 'Chapter not found' },
                    { status: 404 }
                );
            }
        } else {
            const story = await EngagementService.ensureStoryExists(targetId);
            if (!story) {
                return NextResponse.json(
                    { error: 'Story not found' },
                    { status: 404 }
                );
            }
        }

        // Find and delete like (robust query)
        const like = await Like.findOneAndDelete({
            user: user._id,
            $or: [
                { targetType, target: targetId },
                { targetType: targetType.toLowerCase(), target: targetId },
                ...(chapterId ? [{ chapter: chapterId }] : [])
            ]
        });

        if (!like) {
            return NextResponse.json(
                { error: 'Like not found' },
                { status: 404 }
            );
        }

        // Update stats (prevent negative counts)
        if (targetType === 'Chapter') {
            await EngagementService.incrementChapterLikes(targetId, -1);
        } else {
            await EngagementService.incrementStoryLikes(targetId, -1);
        }

        return NextResponse.json({
            message: 'Like removed successfully',
        });
    } catch (error: any) {
        console.error('Unlike error:', error);
        return handleApiError(error, 'Failed to unlike content');
    }
}

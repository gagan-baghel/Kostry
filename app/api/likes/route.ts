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
import { rateLimitGuard } from '@/lib/rate-limit';

export async function POST(request: NextRequest) {
    try {
        const limited = await rateLimitGuard(
            request,
            { key: 'likes:toggle', limit: 60, windowMs: 60_000 },
            'Too many like requests. Please slow down.'
        );
        if (limited) return limited;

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

        const targetType: 'chapter' | 'story' = chapterId ? 'chapter' : 'story';
        const targetLabel = targetType === 'chapter' ? 'Chapter' : 'Story';
        const targetId = chapterId || storyId;
        if (!targetId) {
            return NextResponse.json(
                { error: 'Chapter ID or Story ID is required' },
                { status: 400 }
            );
        }

        if (targetType === 'chapter') {
            const chapter = await EngagementService.ensureChapterExists(targetId, user._id.toString());
            if (!chapter) {
                return NextResponse.json(
                    { error: 'Chapter not found' },
                    { status: 404 }
                );
            }
        } else {
            const story = await EngagementService.ensureStoryExists(targetId, user._id.toString());
            if (!story) {
                return NextResponse.json(
                    { error: 'Story not found' },
                    { status: 404 }
                );
            }
        }

        // Toggle off. Deleting first and branching on what was deleted makes a
        // double-click safe: only one of two racing requests gets the document,
        // so the counter is decremented once, not twice.
        const removed = await Like.findOneAndDelete({
            user: user._id,
            targetType,
            target: targetId,
        });

        if (removed) {
            if (targetType === 'chapter') {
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
            });
        } catch (error: any) {
            // Handle race condition
            if (error.code === 11000) {
                // Already exists, treat as success
                return NextResponse.json({
                    message: `${targetLabel} already liked`,
                    liked: true,
                });
            }
            throw error;
        }

        // Update stats
        if (targetType === 'chapter') {
            await EngagementService.incrementChapterLikes(targetId, 1);
        } else {
            await EngagementService.incrementStoryLikes(targetId, 1);
        }

        return NextResponse.json({
            message: `${targetLabel} liked successfully`,
            liked: true,
        });
    } catch (error: any) {
        console.error('Like error:', error);
        return handleApiError(error, 'Failed to like content');
    }
}

export async function DELETE(request: NextRequest) {
    try {
        const limited = await rateLimitGuard(
            request,
            { key: 'likes:toggle', limit: 60, windowMs: 60_000 },
            'Too many like requests. Please slow down.'
        );
        if (limited) return limited;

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

        const targetType: 'chapter' | 'story' = chapterId ? 'chapter' : 'story';
        const targetId = chapterId || storyId;
        if (!targetId) {
            return NextResponse.json(
                { error: 'Chapter ID or Story ID is required' },
                { status: 400 }
            );
        }

        if (targetType === 'chapter') {
            const chapter = await EngagementService.ensureChapterExists(targetId, user._id.toString());
            if (!chapter) {
                return NextResponse.json(
                    { error: 'Chapter not found' },
                    { status: 404 }
                );
            }
        } else {
            const story = await EngagementService.ensureStoryExists(targetId, user._id.toString());
            if (!story) {
                return NextResponse.json(
                    { error: 'Story not found' },
                    { status: 404 }
                );
            }
        }

        // Find and delete like
        const like = await Like.findOneAndDelete({
            user: user._id,
            targetType,
            target: targetId,
        });

        if (!like) {
            return NextResponse.json(
                { error: 'Like not found' },
                { status: 404 }
            );
        }

        // Update stats (prevent negative counts)
        if (targetType === 'chapter') {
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

// File: app/api/likes/route.ts
// Purpose: Handles creating and deleting likes for chapters or stories, and updates like counts.
// Working: Validates authentication, toggles like status, updates stats on Like/Unlike, and returns status.
// Used by: Frontend like button components to like/unlike content.

import { NextRequest, NextResponse } from 'next/server';
import connectDB from '@/lib/mongodb';
import Like from '@/lib/models/Like';
import Chapter from '@/lib/models/Chapter';
import Story from '@/lib/models/Story';
import { getAuthUser } from '@/lib/middleware/auth';

export async function POST(request: NextRequest) {
    try {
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

        const targetType = chapterId ? 'chapter' : 'story';
        const targetId = chapterId || storyId;

        if (targetType === 'chapter') {
            const chapter = await Chapter.findById(targetId).select('_id');
            if (!chapter) {
                return NextResponse.json(
                    { error: 'Chapter not found' },
                    { status: 404 }
                );
            }
        } else {
            const story = await Story.findById(targetId).select('_id');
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
                ...(chapterId ? [{ chapter: chapterId }] : [])
            ]
        });

        if (existingLike) {
            // Toggle behavior: Unlike if already liked
            await Like.findByIdAndDelete(existingLike._id);

            // Update stats (prevent negative counts)
            if (targetType === 'chapter') {
                const chapter = await Chapter.findById(targetId);
                if (chapter && chapter.stats.likes > 0) {
                    await Chapter.findByIdAndUpdate(targetId, {
                        $inc: { 'stats.likes': -1 },
                    });
                }
            } else {
                const story = await Story.findById(targetId);
                if (story && story.stats.totalLikes > 0) {
                    await Story.findByIdAndUpdate(targetId, {
                        $inc: { 'stats.totalLikes': -1 },
                    });
                }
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
        if (targetType === 'chapter') {
            await Chapter.findByIdAndUpdate(targetId, {
                $inc: { 'stats.likes': 1 },
            });
        } else {
            await Story.findByIdAndUpdate(targetId, {
                $inc: { 'stats.totalLikes': 1 },
            });
        }

        return NextResponse.json({
            message: `${targetType.charAt(0).toUpperCase() + targetType.slice(1)} liked successfully`,
            liked: true,
        });
    } catch (error: any) {
        console.error('Like error:', error);
        return NextResponse.json(
            { error: 'Failed to like content' },
            { status: 500 }
        );
    }
}

export async function DELETE(request: NextRequest) {
    try {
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

        const targetType = chapterId ? 'chapter' : 'story';
        const targetId = chapterId || storyId;

        if (targetType === 'chapter') {
            const chapter = await Chapter.findById(targetId).select('_id');
            if (!chapter) {
                return NextResponse.json(
                    { error: 'Chapter not found' },
                    { status: 404 }
                );
            }
        } else {
            const story = await Story.findById(targetId).select('_id');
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
        if (targetType === 'chapter') {
            const chapter = await Chapter.findById(targetId);
            if (chapter && chapter.stats.likes > 0) {
                await Chapter.findByIdAndUpdate(targetId, {
                    $inc: { 'stats.likes': -1 },
                });
            }
        } else {
            const story = await Story.findById(targetId);
            if (story && story.stats.totalLikes > 0) {
                await Story.findByIdAndUpdate(targetId, {
                    $inc: { 'stats.totalLikes': -1 },
                });
            }
        }

        return NextResponse.json({
            message: 'Like removed successfully',
        });
    } catch (error: any) {
        console.error('Unlike error:', error);
        return NextResponse.json(
            { error: 'Failed to unlike content' },
            { status: 500 }
        );
    }
}

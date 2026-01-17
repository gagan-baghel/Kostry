import { NextRequest, NextResponse } from 'next/server';
import connectDB from '@/lib/mongodb';
import Like from '@/lib/models/Like';
import Chapter from '@/lib/models/Chapter';
import Story from '@/lib/models/Story';
import { getAuthUser } from '@/lib/middleware/auth';

/**
 * Idempotent PUT endpoint for setting like state
 * 
 * Unlike the toggle-based POST endpoint, this explicitly sets
 * liked=true or liked=false, preventing race conditions from
 * rapid clicks or stale client state.
 * 
 * Request body: { targetType: 'story'|'chapter', targetId: string, liked: boolean }
 * Response: { success: true, liked: boolean, likeCount: number }
 */
export async function PUT(request: NextRequest) {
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
        const { targetType, targetId, liked } = body;

        // Validate request
        if (!targetType || !['story', 'chapter'].includes(targetType)) {
            return NextResponse.json(
                { error: 'Invalid targetType. Must be "story" or "chapter"' },
                { status: 400 }
            );
        }

        if (!targetId) {
            return NextResponse.json(
                { error: 'targetId is required' },
                { status: 400 }
            );
        }

        if (typeof liked !== 'boolean') {
            return NextResponse.json(
                { error: 'liked must be a boolean' },
                { status: 400 }
            );
        }

        // Check if target exists
        const TargetModel = targetType === 'story' ? Story : Chapter;
        const target = await TargetModel.findById(targetId);

        if (!target) {
            return NextResponse.json(
                { error: `${targetType} not found` },
                { status: 404 }
            );
        }

        // Check current like state
        const existingLike = await Like.findOne({
            user: user._id,
            $or: [
                { targetType, target: targetId },
                // Backward compatibility for old chapter likes
                ...(targetType === 'chapter' ? [{ chapter: targetId }] : [])
            ]
        });

        const wasLiked = !!existingLike;

        // Idempotent operations - only change state if needed
        if (liked && !wasLiked) {
            // Create like
            try {
                await Like.create({
                    user: user._id,
                    targetType,
                    target: targetId,
                    // For backward compatibility
                    ...(targetType === 'chapter' && { chapter: targetId }),
                });

                // Increment stats
                if (targetType === 'chapter') {
                    await Chapter.findByIdAndUpdate(targetId, {
                        $inc: { 'stats.likes': 1 },
                    });
                } else {
                    await Story.findByIdAndUpdate(targetId, {
                        $inc: { 'stats.totalLikes': 1 },
                    });
                }
            } catch (error: any) {
                // Handle race condition - duplicate key error
                if (error.code === 11000) {
                    // Already liked, treat as success
                }
                else {
                    throw error;
                }
            }
        } else if (!liked && wasLiked) {
            // Delete like
            await Like.findByIdAndDelete(existingLike._id);

            // Decrement stats (prevent negative)
            if (targetType === 'chapter') {
                const chapter = await Chapter.findById(targetId);
                if (chapter && chapter.stats?.likes > 0) {
                    await Chapter.findByIdAndUpdate(targetId, {
                        $inc: { 'stats.likes': -1 },
                    });
                }
            } else {
                const story = await Story.findById(targetId);
                if (story && story.stats?.totalLikes > 0) {
                    await Story.findByIdAndUpdate(targetId, {
                        $inc: { 'stats.totalLikes': -1 },
                    });
                }
            }
        }
        // else: No change needed (idempotent)

        // Always fetch fresh state from database to return
        const finalTarget = await TargetModel.findById(targetId);
        const finalLike = await Like.findOne({
            user: user._id,
            $or: [
                { targetType, target: targetId },
                ...(targetType === 'chapter' ? [{ chapter: targetId }] : [])
            ]
        });

        const likeCount = targetType === 'story'
            ? finalTarget?.stats?.totalLikes ?? 0
            : finalTarget?.stats?.likes ?? 0;

        return NextResponse.json({
            success: true,
            liked: !!finalLike,
            likeCount,
        });

    } catch (error: any) {
        console.error('Set like error:', error);
        return NextResponse.json(
            { error: 'Failed to set like state' },
            { status: 500 }
        );
    }
}

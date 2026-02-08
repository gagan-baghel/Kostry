// File: app/api/likes/check/route.ts
// Purpose: Checks if a user has liked a specific chapter or story.
// Working: Retrieves the authenticated user, validates query params, and queries the Like model.
// Used by: Frontend components that need like status (e.g., Like button).
//
// ⚠️ WARNING: DO NOT USE THIS ENDPOINT FOR FEED RENDERING!
// This endpoint is ONLY for:
// - Single-story detail pages
// - Chapter pages
// - Interaction hydration outside of feed contexts
//
// For feed rendering, use /api/stories which batches engagement data to prevent N+1 queries.

import { NextRequest, NextResponse } from 'next/server';
import connectDB from '@/lib/mongodb';
import Like from '@/lib/models/Like';
import { getAuthUser } from '@/lib/middleware/auth';
import { isValidObjectId } from '@/lib/api/validation';

export async function GET(request: NextRequest) {
    try {
        await connectDB();

        const user = await getAuthUser(request);
        if (!user) {
            return NextResponse.json({ liked: false });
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

        if (targetType === 'Chapter' && !isValidObjectId(targetId)) {
            return NextResponse.json({ liked: false });
        }

        let resolvedTargetId: any = targetId;
        if (targetType === 'Story' && !isValidObjectId(targetId)) {
            const Story = (await import('@/lib/models/Story')).default;
            const story = await Story.findOne({ slug: targetId }).select('_id');
            if (story) {
                resolvedTargetId = story._id;
            } else {
                return NextResponse.json({ liked: false });
            }
        }

        // Optimized query - use simple equality checks
        const like = await Like.findOne({
            user: user._id,
            targetType: { $in: [targetType, targetType.toLowerCase()] },
            target: resolvedTargetId
        }).lean();

        return NextResponse.json({ liked: !!like }, {
            headers: {
                'Cache-Control': 'private, no-store',
                'Vary': 'Cookie',
            }
        });
    } catch (error: any) {
        console.error('Check like error:', error);
        return NextResponse.json(
            { error: 'Failed to check like status' },
            { status: 500 }
        );
    }
}

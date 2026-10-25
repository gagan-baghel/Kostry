// File: app/api/bookmarks/check/route.ts
// Purpose: Checks if a user has bookmarked a specific chapter or story.
// Working: Retrieves the authenticated user, validates query params, resolves story slug if needed, and queries the Bookmark model.
// Used by: Frontend components that need bookmark status (e.g., Bookmark button).
//
// ⚠️ WARNING: DO NOT USE THIS ENDPOINT FOR FEED RENDERING!
// This endpoint is ONLY for:
// - Single-story detail pages
// - Chapter pages
// - Interaction hydration outside of feed contexts
//
// For feeds, use the flags already on /api/stories and /api/feed responses, or
// /api/engagement/flags for a batch of ids.

import { NextRequest, NextResponse } from 'next/server';
import connectDB from '@/lib/mongodb';
import Bookmark from '@/lib/models/Bookmark';
import { getAuthUser } from '@/lib/middleware/auth';
import { isValidObjectId } from '@/lib/api/validation';
import { EngagementService } from '@/lib/services/EngagementService';
import { rateLimitGuard } from '@/lib/rate-limit';

export async function GET(request: NextRequest) {
    try {
        const limited = await rateLimitGuard(
            request,
            { key: 'bookmarks:check', limit: 120, windowMs: 60_000 },
            'Too many requests. Please slow down.'
        );
        if (limited) return limited;

        await connectDB();

        const user = await getAuthUser(request);
        if (!user) {
            return NextResponse.json({ bookmarked: false });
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

        let resolvedTargetId: any = targetId;

        // Resolve slug to ID if needed
        if (targetType === 'story' && !isValidObjectId(targetId)) {
            const Story = (await import('@/lib/models/Story')).default;
            const story = await Story.findOne({ slug: targetId }).select('_id');
            if (story) {
                // Use the resolved ID
                resolvedTargetId = story._id;
            } else {
                // Story not found by slug, so valid bookmark unlikely
                return NextResponse.json({ bookmarked: false });
            }
        }
        if (targetType === 'chapter' && !isValidObjectId(targetId)) {
            return NextResponse.json({ bookmarked: false });
        }

        const targetExists = targetType === 'chapter'
            ? await EngagementService.ensureChapterExists(resolvedTargetId.toString(), user._id.toString())
            : await EngagementService.ensureStoryExists(resolvedTargetId.toString(), user._id.toString());
        if (!targetExists) {
            return NextResponse.json({ bookmarked: false });
        }

        const bookmark = await Bookmark.findOne({
            user: user._id,
            targetType,
            target: resolvedTargetId,
        }).lean();

        return NextResponse.json({ bookmarked: !!bookmark }, {
            headers: {
                'Cache-Control': 'private, no-store',
                'Vary': 'Cookie',
            }
        });
    } catch (error: any) {
        console.error('Check bookmark error:', error);
        return NextResponse.json(
            { error: 'Failed to check bookmark status' },
            { status: 500 }
        );
    }
}

// File: app/api/bookmarks/check/route.ts
// Purpose: Checks if a user has bookmarked a specific chapter or story.
// Working: Retrieves the authenticated user, validates query params, resolves story slug if needed, and queries the Bookmark model.
// Used by: Frontend components that need bookmark status (e.g., Bookmark button).

import { NextRequest, NextResponse } from 'next/server';
import connectDB from '@/lib/mongodb';
import Bookmark from '@/lib/models/Bookmark';
import { getAuthUser } from '@/lib/middleware/auth';

export async function GET(request: NextRequest) {
    try {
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

        const targetType = chapterId ? 'Chapter' : 'Story';
        const targetId = chapterId || storyId;

        const mongoose = await import('mongoose');
        const { isValidObjectId } = mongoose;

        let resolvedTargetId: any = targetId;

        // Resolve slug to ID if needed
        if (targetType === 'Story' && !isValidObjectId(targetId)) {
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


        const bookmark = await Bookmark.findOne({
            user: user._id,
            targetType,
            target: resolvedTargetId,
        }).lean();

        return NextResponse.json({ bookmarked: !!bookmark });
    } catch (error: any) {
        console.error('Check bookmark error:', error);
        return NextResponse.json(
            { error: 'Failed to check bookmark status' },
            { status: 500 }
        );
    }
}

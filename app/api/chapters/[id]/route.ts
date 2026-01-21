// File: app/api/chapters/[id]/route.ts
// Purpose: Retrieves a specific chapter and its child chapters, including like status.
// Working: Finds the chapter by ID or slug, populates author and related data, fetches child chapters, and checks if the current user liked it.
// Used by: Frontend chapter view page to display chapter details and navigation.

import { NextRequest, NextResponse } from 'next/server';
import connectDB from '@/lib/mongodb';
import Chapter from '@/lib/models/Chapter';

export async function GET(
    request: NextRequest,
    context: { params: Promise<{ id: string }> }
) {
    try {
        await connectDB();
        const params = await context.params;
        const { isValidObjectId } = await import('mongoose');

        const query = isValidObjectId(params.id)
            ? { _id: params.id }
            : { slug: params.id };

        const chapter = await Chapter.findOne(query)
            .populate('author', 'username displayName avatar')
            .populate('branchOwner', 'username displayName')
            .populate('parentChapter', 'title slug _id chapterNumber')
            .lean();

        if (!chapter) {
            return NextResponse.json(
                { error: 'Chapter not found' },
                { status: 404 }
            );
        }

        // Get children chapters (exclude pending and rejected)
        const children = await Chapter.find({
            parentChapter: chapter._id,
            branchType: { $in: ['canonical', 'fanfiction'] }
        })
            .populate('author', 'username displayName avatar')
            .sort({ branchType: 1, branchId: 1 })
            .lean();

        // Check if current user liked the chapter
        let isLiked = false;
        const { getAuthUser } = await import('@/lib/middleware/auth');
        const Like = (await import('@/lib/models/Like')).default;

        const user = await getAuthUser(request);
        if (user) {
            const like = await Like.findOne({
                user: user._id,
                chapter: chapter._id,
            });
            isLiked = !!like;
        }

        return NextResponse.json({
            chapter: { ...chapter, isLiked },
            children,
        });
    } catch (error: any) {
        console.error('Get chapter error:', error);
        return NextResponse.json(
            { error: 'Failed to fetch chapter' },
            { status: 500 }
        );
    }
}

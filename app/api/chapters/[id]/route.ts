// File: app/api/chapters/[id]/route.ts
// Purpose: Retrieves a specific chapter and its child chapters, including like status.
// Working: Finds the chapter by ID or slug, populates author and related data, fetches child chapters, and checks if the current user liked it.
// Used by: Frontend chapter view page to display chapter details and navigation.

import { NextRequest, NextResponse } from 'next/server';
import connectDB from '@/lib/mongodb';
import Chapter from '@/lib/models/Chapter';
import Story from '@/lib/models/Story';
import { getAuthUser } from '@/lib/middleware/auth';
import { canViewArchivedChapter, hasArchivedAncestor } from '@/lib/utils/archive';

export async function GET(
    request: NextRequest,
    context: { params: Promise<{ id: string }> }
) {
    try {
        await connectDB();
        // Ensure Story model is registered before populate('story').
        void Story;
        const params = await context.params;
        const { isValidObjectId } = await import('mongoose');
        const user = await getAuthUser(request);

        const query = isValidObjectId(params.id)
            ? { _id: params.id }
            : { slug: params.id };

        const chapter = await Chapter.findOne(query)
            .select('story author branchOwner parentChapter title slug content chapterNumber baseChapterNumber branchType stats createdAt isArchived')
            .populate('author', 'username displayName avatar')
            .populate('branchOwner', 'username displayName')
            .populate('parentChapter', 'title slug _id chapterNumber')
            .populate({
                path: 'story',
                select: 'title slug author',
                populate: { path: 'author', select: '_id username displayName' }
            })
            .lean();

        if (!chapter) {
            return NextResponse.json(
                { error: 'Chapter not found' },
                { status: 404 }
            );
        }

        if (!chapter.isArchived) {
            const hasArchivedParent = await hasArchivedAncestor(chapter._id as any);
            if (hasArchivedParent) {
                return NextResponse.json(
                    { error: 'Chapter not found' },
                    { status: 404 }
                );
            }
        }

        const chapterAny = chapter as any;
        if (chapter.isArchived) {
            const viewerId = user?._id?.toString() || null;
            const chapterAuthorId = chapterAny.author?._id?.toString() || '';
            const storyAuthorId = chapterAny.story?.author?._id?.toString() || null;
            const canView = canViewArchivedChapter({
                chapterAuthorId,
                storyAuthorId,
                branchType: chapter.branchType,
                viewerId,
            });
            if (!canView) {
                return NextResponse.json(
                    { error: 'Chapter not found' },
                    { status: 404 }
                );
            }
        }

        if (chapter.branchType === 'pending') {
            if (!user) {
                return NextResponse.json(
                    { error: 'Chapter not found' },
                    { status: 404 }
                );
            }
            const userId = user._id.toString();
            const authorId = chapterAny.author?._id?.toString();
            const storyAuthorId = chapterAny.story?.author?._id?.toString();
            if (userId !== authorId && userId !== storyAuthorId) {
                return NextResponse.json(
                    { error: 'Chapter not found' },
                    { status: 404 }
                );
            }
        }

        const hasChildren = await Chapter.countDocuments({
            parentChapter: chapter._id,
        });
        (chapter as any).hasChildren = hasChildren > 0;

        // Get children chapters (exclude pending)
        const children = await Chapter.find({
            parentChapter: chapter._id,
            branchType: { $in: ['canonical', 'fanfiction'] }
        })
            .select('title slug chapterNumber branchType author createdAt isArchived')
            .populate('author', 'username displayName avatar')
            .sort({ branchType: 1, branchId: 1 })
            .lean();

        const viewerId = user?._id?.toString() || null;
        const storyAuthorId = chapterAny.story?.author?._id?.toString() || null;
        const filteredChildren = children.filter((child: any) => {
            if (!child.isArchived) return true;
            return canViewArchivedChapter({
                chapterAuthorId: child.author?._id?.toString() || '',
                storyAuthorId,
                branchType: child.branchType,
                viewerId,
            });
        });

        return NextResponse.json({
            chapter,
            children: filteredChildren,
        }, {
            headers: {
                'Cache-Control': 'public, s-maxage=60, stale-while-revalidate=300',
                'Vary': 'Cookie',
            },
        });
    } catch (error: any) {
        console.error('Get chapter error:', error);
        return NextResponse.json(
            { error: 'Failed to fetch chapter' },
            { status: 500 }
        );
    }
}

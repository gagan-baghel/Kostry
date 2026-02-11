import { NextRequest, NextResponse } from 'next/server';
import connectDB from '@/lib/mongodb';
import Chapter from '@/lib/models/Chapter';
import { getAuthUser } from '@/lib/middleware/auth';

export async function GET(
    request: NextRequest,
    context: { params: Promise<{ id: string }> }
) {
    try {
        await connectDB();

        const params = await context.params;
        const { id } = params;
        const mongoose = await import('mongoose');

        let storyId = id;
        if (!mongoose.isValidObjectId(id)) {
            const Story = (await import('@/lib/models/Story')).default;
            const story = await Story.findOne({ slug: id }).select('_id');
            if (story) {
                storyId = story._id.toString();
            } else {
                return NextResponse.json(
                    { error: 'Story not found' },
                    { status: 404 }
                );
            }
        }

        const user = await getAuthUser(request);
        // Get view parameter from query string (default: canonical)
        const { searchParams } = new URL(request.url);
        const view = searchParams.get('view') || 'canonical';
        const limitParam = searchParams.get('limit');
        const pageParam = searchParams.get('page');
        const limit = limitParam ? Math.min(Math.max(parseInt(limitParam, 10) || 0, 1), 200) : null;
        const page = limit ? Math.max(parseInt(pageParam || '1', 10) || 1, 1) : 1;
        const skip = limit ? (page - 1) * limit : 0;

        // Build query based on view type
        const query: any = { story: storyId, isArchived: { $ne: true } };
        if (view === 'canonical') {
            query.branchType = 'canonical';
        } else {
            // For 'universe' or other views, exclude pending
            query.branchType = { $in: ['canonical', 'fanfiction'] };
        }

        const chaptersQuery = Chapter.find(query)
            .select('chapterNumber baseChapterNumber title slug branchType author createdAt isArchived')
            .populate('author', 'username displayName')
            .sort({ baseChapterNumber: 1, chapterNumber: 1, createdAt: 1 });

        if (limit) {
            chaptersQuery.skip(skip).limit(limit);
        }

        const chapters = await chaptersQuery.lean();

        void user;

        const responsePayload: any = {
            chapters,
            view,
        };

        if (limit) {
            responsePayload.pagination = {
                page,
                limit,
                hasMore: chapters.length === limit,
            };
        }

        return NextResponse.json(responsePayload, {
            headers: {
                'Cache-Control': 'public, s-maxage=60, stale-while-revalidate=300',
                'Vary': 'Cookie',
            },
        });
    } catch (error: any) {
        console.error('Get chapters error:', error);
        return NextResponse.json(
            { error: 'Failed to fetch chapters' },
            { status: 500 }
        );
    }
}

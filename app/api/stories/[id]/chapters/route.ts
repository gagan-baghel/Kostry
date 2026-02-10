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

        // Build query based on view type
        const query: any = { story: storyId, isArchived: { $ne: true } };
        if (view === 'canonical') {
            query.branchType = 'canonical';
        } else {
            // For 'universe' or other views, exclude pending
            query.branchType = { $in: ['canonical', 'fanfiction'] };
        }

        const chapters = await Chapter.find(query)
            .select('chapterNumber baseChapterNumber title slug branchType author createdAt isArchived')
            .populate('author', 'username displayName')
            .sort({ baseChapterNumber: 1, chapterNumber: 1, createdAt: 1 })
            .lean();

        void user;

        return NextResponse.json({
            chapters,
            view,
        }, {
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

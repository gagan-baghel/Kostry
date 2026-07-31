import { NextRequest, NextResponse } from 'next/server';
import connectDB from '@/lib/mongodb';
import Chapter from '@/lib/models/Chapter';
import { getAuthUser } from '@/lib/middleware/auth';
import { sanitizePublicAuthor } from '@/lib/utils/anonymization';
import { rateLimitGuard } from '@/lib/rate-limit';

export async function GET(
    request: NextRequest,
    context: { params: Promise<{ id: string }> }
) {
    try {
        const limited = await rateLimitGuard(
            request,
            { key: 'stories:chapters', limit: 120, windowMs: 60_000 },
            'Too many requests. Please slow down.'
        );
        if (limited) return limited;

        await connectDB();

        const params = await context.params;
        const { id } = params;
        const mongoose = await import('mongoose');
        const user = await getAuthUser(request);

        let storyDoc: any = null;
        if (!mongoose.isValidObjectId(id)) {
            const Story = (await import('@/lib/models/Story')).default;
            const story = await Story.findOne({ slug: id }).select('_id author status').lean();
            if (story) {
                storyDoc = story;
            } else {
                return NextResponse.json(
                    { error: 'Story not found' },
                    { status: 404 }
                );
            }
        } else {
            const Story = (await import('@/lib/models/Story')).default;
            const story = await Story.findById(id).select('_id author status').lean();
            if (story) {
                storyDoc = story;
            } else {
                return NextResponse.json(
                    { error: 'Story not found' },
                    { status: 404 }
                );
            }
        }

        const storyId = storyDoc._id.toString();
        const isStoryAuthor = !!user && storyDoc.author.toString() === user._id.toString();
        if (storyDoc.status !== 'published' && !isStoryAuthor) {
            return NextResponse.json(
                { error: 'Story not found' },
                { status: 404 }
            );
        }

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
            .select('chapterNumber baseChapterNumber title slug branchType author createdAt isArchived anonymization')
            .populate('author', 'username displayName avatar moderation role visibility')
            .sort({ baseChapterNumber: 1, chapterNumber: 1, createdAt: 1 });

        if (limit) {
            chaptersQuery.skip(skip).limit(limit);
        }

        const chaptersRaw = await chaptersQuery.lean();
        const chapters = chaptersRaw.map((chapter: any) => ({
            ...chapter,
            author: sanitizePublicAuthor(chapter.author, chapter.anonymization),
        }));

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

        const headers = user
            ? {
                'Cache-Control': 'private, no-store',
                'Vary': 'Cookie',
            }
            : {
                'Cache-Control': 'public, s-maxage=60, stale-while-revalidate=300',
                'Vary': 'Cookie',
            };

        return NextResponse.json(responsePayload, { headers });
    } catch (error: any) {
        console.error('Get chapters error:', error);
        return NextResponse.json(
            { error: 'Failed to fetch chapters' },
            { status: 500 }
        );
    }
}

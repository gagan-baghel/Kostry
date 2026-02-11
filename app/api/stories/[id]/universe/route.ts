import { NextRequest, NextResponse } from 'next/server';
import connectDB from '@/lib/mongodb';
import Chapter from '@/lib/models/Chapter';
import Story from '@/lib/models/Story';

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

        // Check if user is the story author (to show pending chapters)
        const { getAuthUser } = await import('@/lib/middleware/auth');
        const currentUser = await getAuthUser(request);

        const story = await Story.findById(storyId).select('author').lean();
        if (!story) {
            return NextResponse.json(
                { error: 'Story not found' },
                { status: 404 }
            );
        }

        const isStoryAuthor = currentUser && story.author.toString() === currentUser._id.toString();

        // Fetch chapters with server-side filtering to avoid loading hidden data
        const chapterQuery: any = { story: storyId, isArchived: { $ne: true } };
        if (isStoryAuthor) {
            // Author can see pending
            chapterQuery.branchType = { $in: ['canonical', 'fanfiction', 'pending'] };
        } else {
            chapterQuery.branchType = { $in: ['canonical', 'fanfiction'] };
        }

        const visibleChapters = await Chapter.find(chapterQuery)
            .select('chapterNumber baseChapterNumber title slug branchType author parentChapter createdAt')
            .populate('author', 'username displayName')
            .sort({ baseChapterNumber: 1, chapterNumber: 1, createdAt: 1 })
            .lean();

        if (currentUser) {
            const archivedQuery: any = {
                story: storyId,
                isArchived: true,
                $or: [
                    { branchType: 'canonical', author: currentUser._id },
                    { branchType: 'fanfiction', author: currentUser._id },
                ],
            };
            if (isStoryAuthor) {
                archivedQuery.$or.push({ branchType: 'canonical' });
            }
            const archivedChapters = await Chapter.find(archivedQuery)
                .select('chapterNumber baseChapterNumber title slug branchType author parentChapter createdAt isArchived')
                .populate('author', 'username displayName')
                .sort({ baseChapterNumber: 1, chapterNumber: 1, createdAt: 1 })
                .lean();
            const seen = new Set(visibleChapters.map(ch => ch._id.toString()));
            for (const ch of archivedChapters) {
                if (!seen.has(ch._id.toString())) {
                    visibleChapters.push(ch);
                }
            }
        }

        const statsSource = visibleChapters.filter(ch => !ch.isArchived);
        // Group chapters by branch type for statistics
        const groupedByType = {
            canonical: statsSource.filter(ch => ch.branchType === 'canonical'),
            fanfiction: statsSource.filter(ch => ch.branchType === 'fanfiction'),
            pending: statsSource.filter(ch => ch.branchType === 'pending'),
        };

        const stats = {
            total: statsSource.length,
            canonical: groupedByType.canonical.length,
            fanfiction: groupedByType.fanfiction.length,
            pending: groupedByType.pending.length,
        };

        const headers: Record<string, string> = currentUser
            ? {
                'Cache-Control': 'private, no-store',
                'Vary': 'Cookie',
            }
            : {
                'Cache-Control': 'public, s-maxage=60, stale-while-revalidate=300',
            };

        return NextResponse.json({
            chapters: visibleChapters,
            groupedByType,
            stats,
        }, { headers });
    } catch (error: any) {
        console.error('Get universe chapters error:', error);
        return NextResponse.json(
            { error: 'Failed to fetch universe data' },
            { status: 500 }
        );
    }
}

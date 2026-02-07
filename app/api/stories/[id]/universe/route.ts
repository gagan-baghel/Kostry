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

        // Fetch all chapters for the story
        const allChapters = await Chapter.find({ story: storyId })
            .select('chapterNumber baseChapterNumber title slug branchType author parentChapter rejectionMetadata createdAt')
            .populate('author', 'username displayName')
            .populate('rejectionMetadata.rejectedBy', 'username displayName')
            .sort({ baseChapterNumber: 1, chapterNumber: 1, createdAt: 1 })
            .lean();

        // Sanitize legacy 'independent' branch types to 'fanfiction'
        allChapters.forEach((ch: any) => {
            if (ch.branchType === 'independent') {
                ch.branchType = 'fanfiction';
            }
        });

        // Exclude rejected for everyone; only story author can see pending
        const visibleChapters = allChapters.filter(ch =>
            ch.branchType !== 'rejected' && (isStoryAuthor || ch.branchType !== 'pending')
        );

        // Group chapters by branch type for statistics
        const groupedByType = {
            canonical: visibleChapters.filter(ch => ch.branchType === 'canonical'),
            fanfiction: visibleChapters.filter(ch => ch.branchType === 'fanfiction'),
            rejected: visibleChapters.filter(ch => ch.branchType === 'rejected'),
            pending: visibleChapters.filter(ch => ch.branchType === 'pending'),
        };

        const stats = {
            total: visibleChapters.length,
            canonical: groupedByType.canonical.length,
            fanfiction: groupedByType.fanfiction.length,
            rejected: groupedByType.rejected.length,
            pending: groupedByType.pending.length,
        };

        const headers = currentUser
            ? {
                'Cache-Control': 'private, no-store',
                'Vary': 'Cookie',
            }
            : {
                'Cache-Control': 'public, s-maxage=60, stale-while-revalidate=300',
                'Vary': 'Cookie',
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

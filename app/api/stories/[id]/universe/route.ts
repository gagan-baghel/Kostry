import { NextRequest, NextResponse } from 'next/server';
import connectDB from '@/lib/mongodb';
import Chapter from '@/lib/models/Chapter';
import Story from '@/lib/models/Story';
import { sanitizePublicAuthor } from '@/lib/utils/anonymization';
import { rateLimitGuard } from '@/lib/rate-limit';

export async function GET(
    request: NextRequest,
    context: { params: Promise<{ id: string }> }
) {
    try {
        const limited = await rateLimitGuard(
            request,
            { key: 'stories:universe', limit: 60, windowMs: 60_000 },
            'Too many requests. Please slow down.'
        );
        if (limited) return limited;

        await connectDB();

        const params = await context.params;
        const { id } = params;
        const mongoose = await import('mongoose');
        const { getAuthUser } = await import('@/lib/middleware/auth');
        const currentUser = await getAuthUser(request);

        let storyDoc: any = null;
        if (!mongoose.isValidObjectId(id)) {
            storyDoc = await Story.findOne({ slug: id }).select('_id author status').lean();
        } else {
            storyDoc = await Story.findById(id).select('_id author status').lean();
        }

        if (!storyDoc) {
            return NextResponse.json(
                { error: 'Story not found' },
                { status: 404 }
            );
        }

        const storyId = storyDoc._id.toString();
        const isStoryAuthor = !!currentUser && storyDoc.author.toString() === currentUser._id.toString();
        if (storyDoc.status !== 'published' && !isStoryAuthor) {
            return NextResponse.json(
                { error: 'Story not found' },
                { status: 404 }
            );
        }

        // Fetch chapters with server-side filtering to avoid loading hidden data
        const chapterQuery: any = { story: storyId, isArchived: { $ne: true } };
        if (isStoryAuthor) {
            // Author can see pending
            chapterQuery.branchType = { $in: ['canonical', 'fanfiction', 'pending'] };
        } else {
            chapterQuery.branchType = { $in: ['canonical', 'fanfiction'] };
        }

        const visibleChapters = await Chapter.find(chapterQuery)
            .select('chapterNumber baseChapterNumber title slug branchType author parentChapter createdAt anonymization')
            .populate('author', 'username displayName avatar moderation role visibility')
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
                .select('chapterNumber baseChapterNumber title slug branchType author parentChapter createdAt isArchived anonymization')
                .populate('author', 'username displayName avatar moderation role visibility')
                .sort({ baseChapterNumber: 1, chapterNumber: 1, createdAt: 1 })
                .lean();
            const seen = new Set(visibleChapters.map(ch => ch._id.toString()));
            for (const ch of archivedChapters) {
                if (!seen.has(ch._id.toString())) {
                    visibleChapters.push(ch);
                }
            }
        }

        const normalizedChapters = visibleChapters.map((chapter: any) => ({
            ...chapter,
            author: sanitizePublicAuthor(chapter.author, chapter.anonymization),
        }));

        const statsSource = normalizedChapters.filter(ch => !ch.isArchived);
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
            chapters: normalizedChapters,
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

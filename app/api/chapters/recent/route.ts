import { NextRequest, NextResponse } from 'next/server';
import connectDB from '@/lib/mongodb';
import Chapter from '@/lib/models/Chapter';
import Story from '@/lib/models/Story';
import { getAuthUser } from '@/lib/middleware/auth';
import { EngagementService } from '@/lib/services/EngagementService';
import { sanitizePublicAuthor } from '@/lib/utils/anonymization';
import { checkRateLimit } from '@/lib/rate-limit';

export async function GET(request: NextRequest) {
    try {
        const rate = await checkRateLimit(request, {
            key: 'chapters:recent',
            limit: 120,
            windowMs: 60_000,
        });
        if (!rate.allowed) {
            const retryAfter = Math.max(1, Math.ceil((rate.resetAt - Date.now()) / 1000));
            return NextResponse.json(
                { error: 'Too many requests. Please slow down.' },
                { status: 429, headers: { 'Retry-After': String(retryAfter) } }
            );
        }

        await connectDB();
        // Ensure Story model is registered before populate('story').
        void Story;

        const { searchParams } = new URL(request.url);
        const requestedLimit = parseInt(searchParams.get('limit') || '6', 10);
        const limit = Number.isFinite(requestedLimit) ? Math.min(Math.max(requestedLimit, 1), 20) : 6;
        const cursor = searchParams.get('cursor');
        const followingOnly = searchParams.get('following') === '1';

        const user = await getAuthUser(request);

        const query: any = {
            branchType: { $in: ['canonical', 'fanfiction'] },
            isArchived: { $ne: true },
        };

        if (followingOnly) {
            if (!user) {
                return NextResponse.json(
                    { chapters: [], pagination: { nextCursor: null } },
                    { status: 200 }
                );
            }
            const Follow = (await import('@/lib/models/Follow')).default;
            const followingDocs = await Follow.find({ follower: user._id }).select('following').lean();
            const followingIds = followingDocs.map((doc: any) => doc.following);
            if (followingIds.length > 0) {
                query.author = { $in: followingIds };
            } else {
                return NextResponse.json(
                    { chapters: [], pagination: { nextCursor: null } },
                    { status: 200 }
                );
            }
        }

        const parseCursor = (raw: string | null) => {
            if (!raw) return null;
            try {
                const decoded = Buffer.from(raw, 'base64url').toString('utf8');
                return JSON.parse(decoded) as { createdAt: string; _id: string };
            } catch {
                return null;
            }
        };

        const cursorData = parseCursor(cursor);
        if (cursorData?.createdAt) {
            const cursorDate = new Date(cursorData.createdAt);
            query.$or = [
                { createdAt: { $lt: cursorDate } },
                { createdAt: cursorDate, _id: { $lt: cursorData._id } },
            ];
        }

        const chapters = await Chapter.find(query)
            .select('title slug chapterNumber stats createdAt author story anonymization')
            .populate('author', 'username displayName avatar moderation role visibility')
            .populate('story', 'title slug status author')
            .sort({ createdAt: -1, _id: -1 })
            .limit(limit)
            .lean();

        const viewerId = user?._id?.toString() || null;
        const visibleChapters = chapters.filter((chapter: any) => {
            const story = chapter.story;
            if (!story || typeof story !== 'object' || !story.slug) {
                return false;
            }
            if (story.status === 'published') {
                return true;
            }
            if (!viewerId) {
                return false;
            }
            const storyAuthorId = story.author?._id?.toString?.() || story.author?.toString?.();
            const chapterAuthorId = chapter.author?._id?.toString?.() || chapter.author?.toString?.();
            return storyAuthorId === viewerId || chapterAuthorId === viewerId;
        });

        const chapterIds = visibleChapters.map(c => c._id.toString());
        let liked = new Set<string>();
        let bookmarked = new Set<string>();
        if (user && chapterIds.length > 0) {
            const flags = await EngagementService.getEngagementFlags(user._id.toString(), 'chapter', chapterIds);
            liked = flags.liked;
            bookmarked = flags.bookmarked;
        }

        const normalized = visibleChapters
            .map((c: any) => {
                const storyTitle = c.story?.title || 'Unknown Story';
                const storySlug = c.story?.slug;
                return {
                    _id: c._id,
                    title: c.title,
                    slug: `${storySlug}/chapters/${c.slug}`,
                    description: `Chapter ${c.chapterNumber} of ${storyTitle}.`,
                    genre: 'Chapter',
                    author: sanitizePublicAuthor(c.author, c.anonymization),
                    stats: {
                        totalLikes: c.stats?.likes || 0,
                        totalReads: c.stats?.reads || 0,
                        totalBranches: c.stats?.continuations || 0,
                        totalChapters: 0,
                    },
                    createdAt: c.createdAt,
                    type: 'chapter' as const,
                    parentStoryTitle: storyTitle,
                    parentStorySlug: storySlug,
                    isLiked: user ? liked.has(c._id.toString()) : false,
                    isBookmarked: user ? bookmarked.has(c._id.toString()) : false,
                };
            });

        const nextCursor = chapters.length > 0
            ? Buffer.from(JSON.stringify({
                createdAt: chapters[chapters.length - 1].createdAt.toISOString(),
                _id: chapters[chapters.length - 1]._id.toString()
            })).toString('base64url')
            : null;

        return NextResponse.json({ chapters: normalized, pagination: { nextCursor } }, {
            headers: {
                'Cache-Control': 'private, no-store',
                'Vary': 'Cookie',
            }
        });
    } catch (error) {
        console.error('Get recent chapters error:', error);
        return NextResponse.json(
            { error: 'Failed to fetch recent chapters' },
            { status: 500 }
        );
    }
}

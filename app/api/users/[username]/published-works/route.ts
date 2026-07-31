import { NextRequest, NextResponse } from 'next/server';
import connectDB from '@/lib/mongodb';
import Chapter from '@/lib/models/Chapter';
import Story from '@/lib/models/Story';
import { shouldHideUserFromPublic } from '@/lib/utils/anonymization';
import { findUserByUsername } from '@/lib/api/user-lookup';
import { rateLimitGuard } from '@/lib/rate-limit';

/**
 * GET /api/users/[username]/published-works
 *
 * Returns only published works (fanfiction and accepted canonical chapters)
 * for a given user. Excludes pending, archived chapters and chapters from user's own stories.
 *
 * This endpoint is used when viewing another user's profile to show only their
 * publicly accepted contributions.
 */
export async function GET(
    request: NextRequest,
    context: { params: Promise<{ username: string }> }
) {
    try {
        const limited = await rateLimitGuard(
            request,
            { key: 'users:published-works', limit: 60, windowMs: 60_000 },
            'Too many requests. Please slow down.'
        );
        if (limited) return limited;

        await connectDB();

        const params = await context.params;
        const { username } = params;

        // Find user
        const user = await findUserByUsername(username);

        if (!user || shouldHideUserFromPublic(user)) {
            return NextResponse.json(
                { error: 'User not found' },
                { status: 404 }
            );
        }

        // PERFORMANCE: Parallelize queries
        const [userStories, publishedWorks] = await Promise.all([
            // Find all stories authored by this user to exclude them
            Story.find({ author: user._id })
                .select('_id')
                .lean(),

            // Query only published works: accepted canonical and fanfiction chapters
            Chapter.find({
                author: user._id,
                branchType: { $in: ['canonical', 'fanfiction'] }, // Only canonical and fanfiction
                isArchived: { $ne: true },
            })
                .select('_id chapterNumber title slug branchType createdAt story author parentChapter')
                .populate('story', 'title description genre tags stats slug status')
                .populate('author', 'username displayName')
                .populate('parentChapter', 'chapterNumber title slug')
                .sort({ createdAt: -1 })
                .limit(50)
                .lean()
        ]);

        const userStoryIds = new Set(userStories.map(s => s._id.toString()));

        // Filter out chapters from user's own stories
        const filteredPublishedWorks = publishedWorks.filter(
            (chapter: any) =>
                chapter.story?.status === 'published' &&
                !userStoryIds.has(chapter.story?._id?.toString())
        );

        // Format the response data
        const publishedWorksWithMetadata = filteredPublishedWorks.map((chapter: any) => {
            const storyData = chapter.story;

            return {
                _id: chapter._id,
                chapterNumber: chapter.chapterNumber,
                title: chapter.title,
                slug: chapter.slug,
                branchType: chapter.branchType,
                parentChapter: chapter.parentChapter,
                createdAt: chapter.createdAt,
                story: storyData
                    ? {
                        _id: storyData._id,
                        title: storyData.title,
                        description: storyData.description,
                        genre: storyData.genre,
                        tags: storyData.tags,
                        stats: storyData.stats,
                        slug: storyData.slug,
                    }
                    : null,
            };
        });

        return NextResponse.json({
            publishedWorks: publishedWorksWithMetadata,
        }, {
            headers: {
                // PERFORMANCE: Public CDN caching (this endpoint is user-agnostic)
                'Cache-Control': 'public, s-maxage=60, stale-while-revalidate=300',
                // SECURITY: Prevent CDN cache poisoning across compression variants
                'Vary': 'Accept-Encoding',
            },
        });
    } catch (error: any) {
        console.error('Get user published works error:', error);
        return NextResponse.json(
            { error: 'Failed to get published works' },
            { status: 500 }
        );
    }
}

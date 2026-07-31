import { NextRequest, NextResponse } from 'next/server';
import connectDB from '@/lib/mongodb';
import Chapter from '@/lib/models/Chapter';
import Story from '@/lib/models/Story';
import { shouldHideUserFromPublic } from '@/lib/utils/anonymization';
import { findUserByUsername } from '@/lib/api/user-lookup';
import { rateLimitGuard } from '@/lib/rate-limit';

// Update to match Next.js 15+ dynamic route pattern
export async function GET(
    request: NextRequest,
    context: { params: Promise<{ username: string }> }
) {
    try {
        const limited = await rateLimitGuard(
            request,
            { key: 'users:contributions', limit: 60, windowMs: 60_000 },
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

        const currentUser = await (await import('@/lib/middleware/auth')).getAuthUser(request);
        const canViewPrivate =
            currentUser && currentUser._id?.toString() === user._id.toString();

        // Find all chapters written by this user (excluding their own stories)
        const userStories = await Story.find({ author: user._id }).select('_id');
        const userStoryIds = userStories.map(s => s._id);

        const contributionsQuery: any = {
            author: user._id,
            $or: [
                { story: { $nin: userStoryIds } },
                { branchType: 'fanfiction' },
            ],
        };

        if (!canViewPrivate) {
            contributionsQuery.branchType = { $in: ['canonical', 'fanfiction'] };
            contributionsQuery.isArchived = { $ne: true };
        }

        const contributions = await Chapter.find(contributionsQuery)
            .populate('story', 'title description genre tags stats slug status author')
            .populate('author', 'username displayName')
            .populate('parentChapter', 'chapterNumber title slug')
            .sort({ createdAt: -1 })
            .limit(50);

        const visibleContributions = contributions.filter((chapter: any) => {
            const storyData = chapter.story as any;
            if (!storyData) return false;
            if (canViewPrivate) return true;
            return storyData.status === 'published';
        });

        // Return detailed contribution data with metadata
        const contributionsWithMetadata = visibleContributions.map(chapter => {
            const storyData = chapter.story as any; // Type assertion for populated field
            return {
                _id: chapter._id,
                chapterNumber: chapter.chapterNumber,
                title: chapter.title,
                slug: chapter.slug,
                branchType: chapter.branchType,
                parentChapter: chapter.parentChapter,
                isArchived: chapter.isArchived,
                createdAt: chapter.createdAt,
                story: storyData ? {
                    _id: storyData._id,
                    title: storyData.title,
                    description: storyData.description,
                    genre: storyData.genre,
                    tags: storyData.tags,
                    stats: storyData.stats,
                    slug: storyData.slug,
                } : null,
            };
        });

        return NextResponse.json({
            contributions: contributionsWithMetadata,
        });
    } catch (error: any) {
        console.error('Get user contributions error:', error);
        return NextResponse.json(
            { error: 'Failed to get contributions' },
            { status: 500 }
        );
    }
}

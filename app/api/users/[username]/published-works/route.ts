import { NextRequest, NextResponse } from 'next/server';
import connectDB from '@/lib/mongodb';
import Chapter from '@/lib/models/Chapter';
import Story from '@/lib/models/Story';
import User from '@/lib/models/User';

/**
 * GET /api/users/[username]/published-works
 *
 * Returns only published works (independent fanfiction and accepted canonical chapters)
 * for a given user. Excludes pending, rejected chapters and chapters from user's own stories.
 *
 * This endpoint is used when viewing another user's profile to show only their
 * publicly accepted contributions.
 */
export async function GET(
    request: NextRequest,
    context: { params: Promise<{ username: string }> }
) {
    try {
        await connectDB();

        const params = await context.params;
        const { username } = params;

        // Find user
        const user = await User.findOne({ username });

        if (!user) {
            return NextResponse.json(
                { error: 'User not found' },
                { status: 404 }
            );
        }

        // Find all stories authored by this user to exclude them
        const userStories = await Story.find({ author: user._id })
            .select('_id')
            .lean();

        const userStoryIds = userStories.map(s => s._id);

        // Query only published works: accepted canonical and fanfiction chapters
        const publishedWorks = await Chapter.find({
            author: user._id,
            story: { $nin: userStoryIds }, // Exclude chapters from their own stories
            branchType: { $in: ['canonical', 'fanfiction'] }, // Only canonical and fanfiction
            status: 'accepted', // 🔥 REQUIRED: exclude pending & rejected
        })
            .populate('story', 'title description genre tags stats slug')
            .populate('author', 'username displayName')
            .populate('parentChapter', 'chapterNumber title slug')
            .sort({ createdAt: -1 })
            .limit(50)
            .lean();

        // Format the response data
        const publishedWorksWithMetadata = publishedWorks.map((chapter: any) => {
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
        });
    } catch (error: any) {
        console.error('Get user published works error:', error);
        return NextResponse.json(
            { error: 'Failed to get published works' },
            { status: 500 }
        );
    }
}

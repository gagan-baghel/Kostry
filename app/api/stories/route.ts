import { NextRequest, NextResponse } from 'next/server';
import connectDB from '@/lib/mongodb';
import Story from '@/lib/models/Story';
import { getAuthUser } from '@/lib/middleware/auth';

export async function GET(request: NextRequest) {
    try {
        await connectDB();

        const { searchParams } = new URL(request.url);
        const page = parseInt(searchParams.get('page') || '1');
        const limit = parseInt(searchParams.get('limit') || '20');
        const genre = searchParams.get('genre');
        const author = searchParams.get('author');
        const search = searchParams.get('search');

        const skip = (page - 1) * limit;

        // Build query
        const query: any = { status: 'published' };

        if (genre) {
            query.genre = genre;
        }

        if (author) {
            // Check if author is a username or ID
            const User = (await import('@/lib/models/User')).default;
            const authorUser = await User.findOne({ username: author });
            if (authorUser) {
                query.author = authorUser._id;
            } else {
                // Assume it's an ID
                query.author = author;
            }
        }

        if (search) {
            // Use regex for flexible case-insensitive search across multiple fields
            const searchRegex = new RegExp(search, 'i');
            query.$or = [
                { title: searchRegex },
                { description: searchRegex },
                { tags: searchRegex }
            ];
        }

        // Special handling for "following" sort/filter
        const sort = searchParams.get('sort');
        if (sort === 'following') {
            const user = await getAuthUser(request);
            if (user) {
                const User = (await import('@/lib/models/User')).default;
                // Get fresh user data including following list
                const currentUser = await User.findById(user._id).select('following');
                if (currentUser && currentUser.following && currentUser.following.length > 0) {
                    query.author = { $in: currentUser.following };
                } else {
                    // If user follows no one, return no stories (or could return empty array immediately)
                    // Setting a query that will likely match nothing if we want to be strict,
                    // or just let it return generic stories if we want a fallback. 
                    // Standard "Following" feed behavior is empty if following no one.
                    // A trick to return empty result:
                    query._id = { $exists: false };
                }
            } else {
                // return 401? Or just empty? StoryList handles errors.
                // Let's return empty to be safe nicely
                query._id = { $exists: false };
            }
        }

        // Get stories with author populated
        const stories = await Story.find(query)
            .populate('author', 'username displayName avatar')
            .sort({ createdAt: -1 })
            .skip(skip)
            .limit(limit)
            .lean();

        const total = await Story.countDocuments(query);

        return NextResponse.json({
            stories,
            pagination: {
                page,
                limit,
                total,
                totalPages: Math.ceil(total / limit),
            },
        });
    } catch (error: any) {
        console.error('Get stories error:', error);
        return NextResponse.json(
            { error: 'Failed to fetch stories' },
            { status: 500 }
        );
    }
}

export async function POST(request: NextRequest) {
    try {
        await connectDB();

        const user = await getAuthUser(request);
        if (!user) {
            return NextResponse.json(
                { error: 'Authentication required' },
                { status: 401 }
            );
        }

        const body = await request.json();
        const { title, description, genre, coverImage, chapterTitle, chapterContent } = body;

        // Validation
        if (!title || !description || !chapterTitle || !chapterContent) {
            return NextResponse.json(
                { error: 'Title, description, chapter title, and content are required' },
                { status: 400 }
            );
        }

        // Create story
        // Generate base slug
        const { slugify } = await import('@/lib/utils/slugify');
        let slug = slugify(title);

        // Ensure uniqueness
        let counter = 1;
        while (await Story.findOne({ slug })) {
            slug = `${slugify(title)}-${counter}`;
            counter++;
        }

        const story = await Story.create({
            title,
            slug,
            description,
            author: user._id,
            genre: genre || 'General',
            coverImage,
            status: 'published', // Set to published immediately as it has content
            stats: {
                totalChapters: 1,
                totalBranches: 1,
                totalReads: 0,
                totalLikes: 0
            }
        });

        // Create first chapter
        try {
            const Chapter = (await import('@/lib/models/Chapter')).default;

            const { slugify } = await import('@/lib/utils/slugify');
            const chapterSlug = `${story.slug}-${slugify(chapterTitle)}`;

            await Chapter.create({
                story: story._id,
                author: user._id,
                title: chapterTitle,
                slug: chapterSlug,
                content: chapterContent,
                chapterNumber: '1',
                baseChapterNumber: 1,
                branchId: '1',
                branchType: 'canonical',
                branchOwner: user._id,
                parentChapter: null,
            });

            const populatedStory = await Story.findById(story._id)
                .populate('author', 'username displayName avatar')
                .lean();

            return NextResponse.json(
                { story: populatedStory },
                { status: 201 }
            );

        } catch (chapterError) {
            // Manual Rollback: Delete the story if chapter creation fails
            console.error('Failed to create initial chapter, rolling back story:', chapterError);
            await Story.findByIdAndDelete(story._id);
            throw new Error('Failed to create initial chapter');
        }

    } catch (error: any) {
        console.error('Create story error:', error);
        return NextResponse.json(
            { error: error.message || 'Failed to create story' },
            { status: 500 }
        );
    }
}

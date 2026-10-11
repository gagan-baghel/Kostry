import { unstable_cache } from 'next/cache';
import { PUBLIC_IDENTITY_TAG, CATALOG_TAG } from '@/lib/cache-tags';
import connectDB from '@/lib/mongodb';
import Story from '@/lib/models/Story';
import Chapter from '@/lib/models/Chapter';
// Registers the User schema so .populate('author') works in this module's
// queries (without it Mongoose throws MissingSchemaError("User")).
import '@/lib/models/User';
import { sanitizePublicAuthor } from '@/lib/utils/anonymization';

const PUBLIC_STORY_AUTHOR_SELECT = 'username displayName avatar moderation role visibility';
const STORY_REVALIDATE_SECONDS = 120;

/**
 * Public, anonymous read path for the story detail page.
 *
 * These mirror `GET /api/stories/[id]` and `GET /api/stories/[id]/chapters` for
 * the unauthenticated viewer, but are called directly from the Server Component
 * instead of over an HTTP loopback to our own API. That removes one extra
 * serverless invocation + network round-trip per render on the most-trafficked
 * page, while preserving the same 120s time-based cache via `unstable_cache`.
 *
 * Results are serialized to plain objects (ObjectId/Date carry `toJSON` and are
 * not cache- or Client-Component-safe otherwise).
 */
function toPlain<T>(value: T): T {
    return JSON.parse(JSON.stringify(value));
}

async function loadPublicStory(idOrSlug: string) {
    await connectDB();
    const { isValidObjectId } = await import('mongoose');

    let story: any = null;
    if (isValidObjectId(idOrSlug)) {
        story = await Story.findById(idOrSlug)
            .select('title slug description genre tags stats coverImage createdAt updatedAt author status')
            .populate('author', PUBLIC_STORY_AUTHOR_SELECT)
            .lean();
    }
    if (!story) {
        story = await Story.findOne({ slug: idOrSlug })
            .select('title slug description genre tags stats coverImage createdAt updatedAt author status')
            .populate('author', PUBLIC_STORY_AUTHOR_SELECT)
            .lean();
    }

    // Anonymous viewers only ever see published stories (drafts 404), matching
    // the API route's visibility rule for an unauthenticated request.
    if (!story || story.status !== 'published') {
        return null;
    }

    return toPlain({ ...story, author: sanitizePublicAuthor(story.author) });
}

async function loadPublicStoryChapters(storyId: string) {
    await connectDB();

    // Default 'canonical' view, excluding archived — identical to the chapters
    // route's behavior for an anonymous request with no `view` param.
    const chaptersRaw = await Chapter.find({
        story: storyId,
        isArchived: { $ne: true },
        branchType: 'canonical',
    })
        .select('chapterNumber baseChapterNumber title slug branchType author createdAt isArchived anonymization')
        .populate('author', PUBLIC_STORY_AUTHOR_SELECT)
        .sort({ baseChapterNumber: 1, chapterNumber: 1, createdAt: 1 })
        .lean();

    return toPlain(
        chaptersRaw.map((chapter: any) => ({
            ...chapter,
            author: sanitizePublicAuthor(chapter.author, chapter.anonymization),
        }))
    );
}

/** Cached public story document, or null if not found / not published. */
export function getPublicStory(idOrSlug: string) {
    return unstable_cache(
        () => loadPublicStory(idOrSlug),
        ['public-story', idOrSlug],
        { revalidate: STORY_REVALIDATE_SECONDS, tags: [`story:${idOrSlug}`, PUBLIC_IDENTITY_TAG] }
    )();
}

/** Cached canonical chapter list for a story id. Throws on DB failure (not cached). */
export function getPublicStoryChapters(storyId: string) {
    return unstable_cache(
        () => loadPublicStoryChapters(storyId),
        ['public-story-chapters', storyId],
        { revalidate: STORY_REVALIDATE_SECONDS, tags: [`story-chapters:${storyId}`, PUBLIC_IDENTITY_TAG] }
    )();
}

/**
 * First page of the trending feed (home and explore), for the cached page
 * render. Public data only: no viewer, so no like/bookmark flags — StoryList
 * fills those in client-side. Order and cursor match `GET /api/stories?sort=
 * trending`, so infinite scroll continues from here through the API.
 */
async function loadTrendingFeedPage(limit: number) {
    try {
        await connectDB();
        const stories: any[] = await Story.find({ status: 'published' })
            .select('title slug description genre tags stats createdAt updatedAt author')
            .populate('author', PUBLIC_STORY_AUTHOR_SELECT)
            .sort({ 'stats.totalLikes': -1, 'stats.totalReads': -1, createdAt: -1, _id: -1 })
            .limit(limit)
            .lean();

        const last = stories[stories.length - 1];
        const nextCursor = stories.length === limit && last
            ? Buffer.from(JSON.stringify({
                values: {
                    'stats.totalLikes': last.stats?.totalLikes ?? 0,
                    'stats.totalReads': last.stats?.totalReads ?? 0,
                    createdAt: new Date(last.createdAt).toISOString(),
                    _id: last._id.toString(),
                },
                _id: last._id.toString(),
            })).toString('base64url')
            : null;

        return {
            stories: toPlain(stories.map((story) => ({ ...story, author: sanitizePublicAuthor(story.author) }))),
            nextCursor,
        };
    } catch (error) {
        // Render the page with an empty feed rather than failing it; logged so
        // a broken query is not mistaken for "no stories".
        console.error('getTrendingFeedPage failed:', error);
        return { stories: [], nextCursor: null };
    }
}

export function getTrendingFeedPage(limit: number) {
    return unstable_cache(() => loadTrendingFeedPage(limit), ['trending-feed', String(limit)], {
        revalidate: 60,
        tags: [CATALOG_TAG, PUBLIC_IDENTITY_TAG],
    })();
}

import { unstable_cache } from 'next/cache';
import { PUBLIC_IDENTITY_TAG, CATALOG_TAG } from '@/lib/cache-tags';
import { toPlain } from '@/lib/utils/to-plain';
import connectDB from '@/lib/mongodb';
import Story from '@/lib/models/Story';
import Chapter from '@/lib/models/Chapter';
// Registers the User schema so .populate('author') works in this module's
// queries (without it Mongoose throws MissingSchemaError("User")).
import '@/lib/models/User';
import { PUBLIC_AUTHOR_SELECT, sanitizePublicAuthor, shouldHideUserFromPublic } from '@/lib/utils/anonymization';
import { encodeStoryCursor, type SortField } from '@/lib/api/cursor';
import { findStoryByIdOrSlug } from '@/lib/services/StoryService';
import { log } from '@/lib/log';

/** Same order as `GET /api/stories?sort=trending`, so infinite scroll continues from the cached first page. */
const TRENDING_SORT_FIELDS: SortField[] = [
    { field: 'stats.totalLikes', dir: -1 },
    { field: 'stats.totalReads', dir: -1 },
    { field: 'createdAt', dir: -1 },
    { field: '_id', dir: -1 },
];
const SIDEBAR_TRENDING_COUNT = 4;
const STORY_REVALIDATE_SECONDS = 120;

async function loadPublicStory(idOrSlug: string) {
    await connectDB();
    const story = await findStoryByIdOrSlug(
        idOrSlug,
        'title slug description genre tags stats coverImage createdAt updatedAt author status',
    );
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
        .populate('author', PUBLIC_AUTHOR_SELECT)
        .sort({ baseChapterNumber: 1, chapterNumber: 1, createdAt: 1 })
        .lean();

    return toPlain(
        chaptersRaw.map((chapter) => ({
            ...chapter,
            author: sanitizePublicAuthor(chapter.author, chapter.anonymization),
        })),
    );
}

/** Cached public story document, or null if not found / not published. */
export function getPublicStory(idOrSlug: string) {
    return unstable_cache(() => loadPublicStory(idOrSlug), ['public-story', idOrSlug], {
        revalidate: STORY_REVALIDATE_SECONDS,
        tags: [`story:${idOrSlug}`, PUBLIC_IDENTITY_TAG],
    })();
}

/** Cached canonical chapter list for a story id. Throws on DB failure (not cached). */
export function getPublicStoryChapters(storyId: string) {
    return unstable_cache(() => loadPublicStoryChapters(storyId), ['public-story-chapters', storyId], {
        revalidate: STORY_REVALIDATE_SECONDS,
        tags: [`story-chapters:${storyId}`, PUBLIC_IDENTITY_TAG],
    })();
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
        const stories = await Story.find({ status: 'published' })
            .select('title slug description genre tags stats createdAt updatedAt author')
            .populate('author', PUBLIC_AUTHOR_SELECT)
            .sort(Object.fromEntries(TRENDING_SORT_FIELDS.map(({ field, dir }) => [field, dir])))
            .limit(limit)
            .lean();

        const last = stories.length === limit ? stories[stories.length - 1] : null;
        const nextCursor = last ? encodeStoryCursor(last, TRENDING_SORT_FIELDS) : null;

        return {
            stories: toPlain(stories.map((story) => ({ ...story, author: sanitizePublicAuthor(story.author) }))),
            nextCursor,
        };
    } catch (error) {
        // Render the page with an empty feed rather than failing it; logged so
        // a broken query is not mistaken for "no stories".
        log.error('stories.trending_feed_failed', { error });
        return { stories: [], nextCursor: null };
    }
}

export function getTrendingFeedPage(limit: number) {
    return unstable_cache(() => loadTrendingFeedPage(limit), ['trending-feed', String(limit)], {
        revalidate: 60,
        tags: [CATALOG_TAG, PUBLIC_IDENTITY_TAG],
    })();
}

/**
 * The sidebar's top trending stories. Over-fetches, then drops stories by
 * banned or disabled authors: a recommendation surface shouldn't amplify them
 * (the same rule the For You engine applies). Direct links still work.
 */
export const getSidebarTrendingStories = unstable_cache(
    async () => {
        await connectDB();
        const fetched = await Story.find({ status: 'published' })
            .select('title stats slug genre author')
            .populate('author', PUBLIC_AUTHOR_SELECT)
            .sort({ 'stats.totalLikes': -1, 'stats.totalReads': -1, 'stats.totalChapters': -1, createdAt: -1 })
            .limit(SIDEBAR_TRENDING_COUNT * 3)
            .lean();
        return toPlain(
            fetched
                .filter((story) => story.author && !shouldHideUserFromPublic(story.author))
                .slice(0, SIDEBAR_TRENDING_COUNT)
                .map((story) => ({ ...story, author: sanitizePublicAuthor(story.author) })),
        );
    },
    ['trending-stories-v2'],
    { revalidate: 60, tags: [CATALOG_TAG, PUBLIC_IDENTITY_TAG] },
);

/**
 * Cache tags for the public read paths, plus the invalidation calls that make
 * them mean something.
 *
 * The tags used to be declared in the query services and never invoked — no
 * `revalidateTag` existed anywhere in the codebase — so every cached read was
 * TTL-only and the 120s window was imposed by the missing invalidation rather
 * than by any real requirement. With push invalidation the TTL can be long,
 * because a write clears the entry immediately.
 *
 * A story is addressable by id OR slug and both are used as cache keys, so
 * every invalidation clears both variants.
 */

import { revalidateTag } from 'next/cache';

export const storyTag = (idOrSlug: string) => `story:${idOrSlug}`;
export const storyChaptersTag = (storyId: string) => `story-chapters:${storyId}`;
export const chapterTag = (storyId: string, chapterSlug: string) => `chapter:${storyId}:${chapterSlug}`;
export const universeTag = (storyId: string) => `universe:${storyId}`;
/** Everything that feeds sitemaps, feeds and genre hubs. */
export const CATALOG_TAG = 'catalog';

function safeRevalidate(tag: string) {
    try {
        // Next 16 requires a cache-life profile alongside the tag. 'max' purges
        // every entry carrying the tag regardless of the profile it was written
        // under, which is what a content write means here.
        revalidateTag(tag, 'max');
    } catch (error) {
        // Never fail a write because a cache purge failed; the TTL still bounds
        // staleness. Logged so a broken invalidation isn't silent.
        console.error(`revalidateTag(${tag}) failed:`, error);
    }
}

/**
 * Call after any write that changes a story document or its chapter list.
 *
 * Both the id and the slug are cleared because a story is addressable by
 * either, and the cache key is whatever the incoming URL used — clearing only
 * one leaves the other serving stale content.
 */
export function revalidateStory(params: { storyId?: string | null; storySlug?: string | null }) {
    const keys = [params.storyId, params.storySlug].filter(Boolean) as string[];
    for (const key of keys) {
        safeRevalidate(storyTag(key));
        safeRevalidate(storyChaptersTag(key));
        safeRevalidate(universeTag(key));
    }
    safeRevalidate(CATALOG_TAG);
}

/** Call after any write that changes a single chapter's content or visibility. */
export function revalidateChapter(params: {
    storyId?: string | null;
    storySlug?: string | null;
    chapterSlug?: string | null;
}) {
    const { chapterSlug } = params;
    if (chapterSlug) {
        for (const key of [params.storyId, params.storySlug].filter(Boolean) as string[]) {
            safeRevalidate(chapterTag(key, chapterSlug));
        }
    }
    revalidateStory(params);
}

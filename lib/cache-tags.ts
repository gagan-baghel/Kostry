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
import { after } from 'next/server';
import { pingIndexNow } from '@/lib/seo/indexnow';
import { log } from '@/lib/log';

export const storyTag = (idOrSlug: string) => `story:${idOrSlug}`;
export const storyChaptersTag = (storyId: string) => `story-chapters:${storyId}`;
export const chapterTag = (storyId: string, chapterSlug: string) => `chapter:${storyId}:${chapterSlug}`;
export const universeTag = (storyId: string) => `universe:${storyId}`;
/** Everything that feeds sitemaps, feeds and genre hubs. */
export const CATALOG_TAG = 'catalog';
export const PUBLIC_IDENTITY_TAG = 'public-identities';
export const suggestionsTag = (userId: string) => `suggestions:${userId}`;

export function revalidateSuggestions(userId: string) {
    safeRevalidate(suggestionsTag(userId));
}

/**
 * Push the changed URLs to IndexNow after the response is sent.
 *
 * Scheduled through `after()` so a third-party round trip never lands on the
 * write's response path. Only canonical slug URLs are announced — a story is
 * also addressable by id, and advertising that form would ask search engines
 * to index a non-canonical duplicate.
 */
function announce(paths: string[]) {
    if (paths.length === 0) return;
    try {
        after(() => pingIndexNow(paths));
    } catch (error) {
        // `after()` throws outside a request scope (scripts, tests). The tag
        // purge above is the part that matters; announcing is a bonus.
        log.warn('indexnow.schedule_skipped', { error });
    }
}

function safeRevalidate(tag: string) {
    try {
        revalidateTag(tag, { expire: 0 });
    } catch (error) {
        // Never fail a write because a cache purge failed; the TTL still bounds
        // staleness. Logged so a broken invalidation isn't silent.
        log.error('cache.revalidate_failed', { tag, error });
    }
}

export function revalidatePublicIdentity() {
    safeRevalidate(PUBLIC_IDENTITY_TAG);
    safeRevalidate(CATALOG_TAG);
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

    if (params.storySlug) {
        announce([
            `/stories/${params.storySlug}`,
            `/stories/${params.storySlug}/universe`,
            '/explore',
            '/genres',
        ]);
    }
}

/** Call after any write that changes a single chapter's content or visibility. */
export function revalidateChapter(params: {
    storyId?: string | null;
    storySlug?: string | null;
    chapterSlug?: string | null;
}) {
    const { chapterSlug, storySlug } = params;
    if (chapterSlug) {
        for (const key of [params.storyId, storySlug].filter(Boolean) as string[]) {
            safeRevalidate(chapterTag(key, chapterSlug));
        }
    }
    revalidateStory(params);

    if (storySlug && chapterSlug) {
        announce([`/stories/${storySlug}/chapters/${chapterSlug}`]);
    }
}

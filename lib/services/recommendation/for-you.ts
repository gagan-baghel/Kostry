// The For You feed: the full pipeline for signed-in viewers, a cached public ranking otherwise.

import { Types } from 'mongoose';
import { unstable_cache } from 'next/cache';
import { toPlain, type Plain } from '@/lib/utils/to-plain';
import connectDB from '@/lib/mongodb';
import StoryInteraction from '@/lib/models/StoryInteraction';
import { EngagementService } from '@/lib/services/EngagementService';
import { CATALOG_TAG } from '@/lib/cache-tags';
import { log } from '@/lib/log';
import {
    NO_VIEWER,
    affinity,
    decodeFeedCursor,
    encodeFeedCursor,
    type Rng,
    type ViewerSignals,
} from '@/lib/utils/feed-ranking';
import { FATIGUE_WINDOW_MS, MAX_FEED_PAGES, PUBLIC_POOL_SIZE, oid, type FeedViewer } from './shared';
import { loadViewerContext } from './viewer-context';
import { addAll, globalSources, retrieveCandidates, type Sources } from './candidates';
import { hydrate, type Candidate } from './hydrate';
import { present, publicUsernames, rank } from './rank';

export type FeedStory = Plain<ReturnType<typeof present> & { isLiked: boolean; isBookmarked: boolean }>;

export interface FeedPage {
    stories: FeedStory[];
    nextCursor: string | null;
}

/**
 * One page of the viewer's For You feed. Signed-out viewers get the public
 * ranking. Recording the page as served happens before returning, so the next
 * page request — which excludes everything served this session — cannot race
 * it.
 */
export async function getForYouPage(
    viewer: FeedViewer | null,
    opts: { limit: number; cursor?: string | null; rng?: Rng },
): Promise<FeedPage> {
    await connectDB();
    const cursor = decodeFeedCursor(opts.cursor);
    if (!viewer) return getPublicForYouPage(opts.limit, cursor?.p ?? 0);

    const now = Date.now();
    // A public cursor (s = 0) carried over a sign-in starts a fresh session.
    const personal = cursor && cursor.s > 0 ? cursor : null;
    const sessionStart = personal?.s ?? now;
    const page = personal?.p ?? 0;
    if (page >= MAX_FEED_PAGES) return { stories: [], nextCursor: null };

    const ctx = await loadViewerContext(viewer, now);
    const { sources, coEngaged } = await retrieveCandidates(ctx, now);

    // 4. Filters. The cheap id-only ones run before hydration.
    const ids = [...sources.keys()].filter((id) => !ctx.notInterested.has(id) && !ctx.reported.has(id));
    const hydrated = await hydrate(ids, now, ctx);
    const eligible = hydrated.filter((c) => {
        if (ctx.muted.has(c.signals.authorId)) return false;
        const servedAt = c.interaction?.lastServedAt ? new Date(c.interaction.lastServedAt).getTime() : 0;
        return servedAt < sessionStart;
    });
    // The viewer's own stories are not recommendations — but on a catalogue
    // that is mostly theirs, filtering them outright left For You empty for
    // its most active writer. They backfill, ranked after everyone else's.
    const candidates = eligible.filter((c) => c.signals.authorId !== ctx.idStr);
    const ownStories = eligible.filter((c) => c.signals.authorId === ctx.idStr);

    // Item-to-item co-engagement, cosine-normalised: co-likes divided by the
    // geometric mean of both sides' like counts, then scaled to the best match.
    const cosine = new Map<string, number>();
    for (const c of candidates) {
        const co = coEngaged.get(c.signals.id);
        if (co) cosine.set(c.signals.id, co / Math.sqrt(Math.max(1, c.signals.likes) * Math.max(1, ctx.seeds.length)));
    }
    const maxCosine = Math.max(0, ...cosine.values());

    const viewerFor = (c: Candidate): ViewerSignals => {
        const seen = ctx.seenAt.get(c.signals.id) ?? null;
        const windowStart = c.interaction?.servedWindowStart ? new Date(c.interaction.servedWindowStart).getTime() : 0;
        const engagedSinceServed = seen !== null && seen >= windowStart;
        const unengagedServes =
            windowStart > now - FATIGUE_WINDOW_MS && !engagedSinceServed ? c.interaction?.servedCount || 0 : 0;
        return {
            affinity: affinity(ctx.profile, c.signals),
            inNetwork: ctx.followingSet.has(c.signals.authorId),
            followedLikers: c.followedLikers.length,
            followedContributors: c.followedContributors.length,
            coEngagement: maxCosine > 0 ? (cosine.get(c.signals.id) || 0) / maxCosine : 0,
            lastSeenAt: seen,
            unengagedServes,
            isWriter: ctx.isWriter,
        };
    };

    const rng = opts.rng ?? Math.random;
    const ranked = rank(candidates, viewerFor, now, rng);
    ranked.push(...rank(ownStories, viewerFor, now, rng));
    const pageItems = ranked.slice(0, opts.limit);
    if (pageItems.length === 0) return { stories: [], nextCursor: null };

    const pageIds = pageItems.map((item) => item.id);
    const [names, flags] = await Promise.all([
        publicUsernames([
            ...new Set(pageItems.flatMap((i) => [...i.candidate.followedContributors, ...i.candidate.followedLikers])),
        ]),
        EngagementService.getEngagementFlags(ctx.idStr, 'story', pageIds),
        recordServed(ctx.id, pageIds, now),
    ]);

    const stories = pageItems.map((item) => ({
        ...present(item, sources.get(item.id), names, ctx, now),
        isLiked: flags.liked.has(item.id),
        isBookmarked: flags.bookmarked.has(item.id),
    }));

    const hasMore = ranked.length > opts.limit && page + 1 < MAX_FEED_PAGES;
    return {
        stories: toPlain(stories),
        nextCursor: hasMore ? encodeFeedCursor({ s: sessionStart, p: page + 1 }) : null,
    };
}

/**
 * 7. Remember what was served. The count resets once its window is a week
 * old, so fatigue reflects recent exposure, not all-time.
 *
 * Native driver bulkWrite: an update pipeline is needed to reset the window
 * conditionally, and Mongoose's casting of pipeline updates is opt-in per
 * call and not reliable inside bulkWrite.
 */
async function recordServed(user: Types.ObjectId, storyIds: string[], now: number) {
    const at = new Date(now);
    const windowOpen = { $gte: [{ $ifNull: ['$servedWindowStart', new Date(0)] }, new Date(now - FATIGUE_WINDOW_MS)] };
    try {
        await StoryInteraction.collection.bulkWrite(
            storyIds.map((id) => ({
                updateOne: {
                    filter: { user, story: oid(id) },
                    update: [
                        {
                            $set: {
                                servedCount: {
                                    $cond: [windowOpen, { $add: [{ $ifNull: ['$servedCount', 0] }, 1] }, 1],
                                },
                                servedWindowStart: { $cond: [windowOpen, '$servedWindowStart', at] },
                                lastServedAt: at,
                                views: { $ifNull: ['$views', 0] },
                                chapterReads: { $ifNull: ['$chapterReads', 0] },
                                dwells: { $ifNull: ['$dwells', 0] },
                                createdAt: { $ifNull: ['$createdAt', at] },
                                updatedAt: at,
                            },
                        },
                    ],
                    upsert: true,
                },
            })),
            { ordered: false },
        );
    } catch (error) {
        // Losing an impression only weakens fatigue and page de-duplication
        // (the client also de-duplicates); it must not fail the feed.
        log.warn('feed.record_served_failed', { error });
    }
}

const loadPublicRanking = async () => {
    await connectDB();
    const now = Date.now();
    const global = await globalSources(now, { popular: 60, fresh: 40, rising: 30 });
    const sources: Sources = new Map();
    addAll(sources, global.popular, 'popular');
    addAll(sources, global.fresh, 'fresh');
    addAll(sources, global.rising, 'rising');

    const candidates = await hydrate([...sources.keys()], now);
    const ranked = rank(candidates, () => NO_VIEWER, now).slice(0, PUBLIC_POOL_SIZE);
    const names = new Map<string, string>();
    return toPlain(
        ranked.map((item) => ({
            ...present(item, sources.get(item.id), names, null, now),
            isLiked: false,
            isBookmarked: false,
        })),
    );
};

/**
 * The signed-out For You feed: deterministic, shared by every visitor, and
 * cached for a minute (and purged with the rest of the catalogue on writes).
 */
export async function getPublicForYouPage(limit: number, page = 0): Promise<FeedPage> {
    const ranked = await unstable_cache(loadPublicRanking, ['public-for-you'], {
        revalidate: 60,
        tags: [CATALOG_TAG],
    })();
    const start = page * limit;
    const stories = ranked.slice(start, start + limit);
    const hasMore = start + limit < ranked.length;
    return { stories, nextCursor: hasMore ? encodeFeedCursor({ s: 0, p: page + 1 }) : null };
}

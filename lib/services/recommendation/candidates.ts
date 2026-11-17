// Stage 2 — candidate sources: in-network, interest, similar readers, popular, fresh and rising.

import { Types } from 'mongoose';
import { unstable_cache } from 'next/cache';
import Story from '@/lib/models/Story';
import Chapter from '@/lib/models/Chapter';
import Like from '@/lib/models/Like';
import { CATALOG_TAG } from '@/lib/cache-tags';
import { DAY_MS, PUBLIC_BRANCHES, oid, str, type Source } from './shared';
import type { ViewerContext } from './viewer-context';

export type Sources = Map<string, Set<Source>>;

export function addAll(sources: Sources, ids: unknown[], source: Source) {
    for (const id of ids) {
        const key = str(id);
        if (!sources.has(key)) sources.set(key, new Set());
        sources.get(key)!.add(source);
    }
}

/** Shared by the personalised and public feeds. */
export async function globalSources(now: number, sizes = { popular: 40, fresh: 40, rising: 40 }) {
    const [popular, fresh, rising] = await Promise.all([
        Story.find({ status: 'published' })
            .sort({ 'stats.totalLikes': -1, 'stats.totalReads': -1, createdAt: -1 })
            .limit(sizes.popular)
            .select('_id')
            .lean(),
        Story.find({ status: 'published', createdAt: { $gte: new Date(now - 21 * DAY_MS) } })
            .sort({ createdAt: -1 })
            .limit(sizes.fresh)
            .select('_id')
            .lean(),
        Chapter.aggregate<{ _id: Types.ObjectId }>([
            {
                $match: {
                    createdAt: { $gte: new Date(now - 7 * DAY_MS) },
                    branchType: { $in: PUBLIC_BRANCHES },
                    isArchived: { $ne: true },
                },
            },
            { $group: { _id: '$story', n: { $sum: 1 } } },
            { $sort: { n: -1 } },
            { $limit: sizes.rising },
        ]),
    ]);
    return {
        popular: popular.map((s) => s._id),
        fresh: fresh.map((s) => s._id),
        rising: rising.map((r) => r._id),
    };
}

/**
 * The personalised feed's copy of the global pools. They are the same for
 * every viewer, so one computation serves every signed-in feed request for a
 * minute instead of re-running the rising-stories aggregation on every page of
 * every scroll. Ids come back as strings on a cache hit; `str()` takes both.
 */
const cachedGlobalSources = unstable_cache(() => globalSources(Date.now()), ['for-you-global-sources'], {
    revalidate: 60,
    tags: [CATALOG_TAG],
});

/**
 * "Readers who liked what you liked also liked": the people who liked the
 * viewer's seeds, and what else they liked, counted per story. Normalised by
 * popularity later, so a story everyone likes doesn't win by default.
 */
async function coEngagedStories(seeds: Types.ObjectId[], exclude: Types.ObjectId): Promise<Map<string, number>> {
    if (seeds.length === 0) return new Map();
    const coLikes = await Like.find({ targetType: 'story', target: { $in: seeds }, user: { $ne: exclude } })
        .sort({ createdAt: -1 })
        .limit(500)
        .select('user')
        .lean();
    const coUsers = [...new Set(coLikes.map((l) => str(l.user)))].slice(0, 150).map(oid);
    if (coUsers.length === 0) return new Map();
    const rows = await Like.aggregate<{ _id: Types.ObjectId; co: number }>([
        { $match: { user: { $in: coUsers }, targetType: 'story', target: { $nin: seeds } } },
        { $group: { _id: '$target', co: { $sum: 1 } } },
        { $sort: { co: -1 } },
        { $limit: 80 },
    ]);
    return new Map(rows.map((r) => [str(r._id), r.co]));
}

export async function retrieveCandidates(ctx: ViewerContext, now: number) {
    const published = { status: 'published' as const };
    const interestFilter = [
        ...(ctx.topGenres.length ? [{ genre: { $in: ctx.topGenres } }] : []),
        ...(ctx.topTags.length ? [{ tags: { $in: ctx.topTags } }] : []),
    ];
    const hasFollowing = ctx.following.length > 0;

    const [network, networkBranches, interestTop, interestNew, coEngaged, global] = await Promise.all([
        hasFollowing
            ? Story.find({ ...published, author: { $in: ctx.following } })
                  .sort({ createdAt: -1 })
                  .limit(60)
                  .select('_id')
                  .lean()
            : [],
        hasFollowing
            ? Chapter.find({
                  author: { $in: ctx.following },
                  branchType: { $in: PUBLIC_BRANCHES },
                  isArchived: { $ne: true },
                  createdAt: { $gte: new Date(now - 30 * DAY_MS) },
              })
                  .sort({ createdAt: -1 })
                  .limit(200)
                  .select('story')
                  .lean()
            : [],
        interestFilter.length
            ? Story.find({ ...published, $or: interestFilter })
                  .sort({ 'stats.totalLikes': -1, createdAt: -1 })
                  .limit(80)
                  .select('_id')
                  .lean()
            : [],
        interestFilter.length
            ? Story.find({ ...published, $or: interestFilter })
                  .sort({ createdAt: -1 })
                  .limit(40)
                  .select('_id')
                  .lean()
            : [],
        coEngagedStories(ctx.seeds, ctx.id),
        cachedGlobalSources(),
    ]);

    const sources: Sources = new Map();
    addAll(
        sources,
        network.map((s) => s._id),
        'network',
    );
    addAll(
        sources,
        networkBranches.map((c) => c.story),
        'network_branch',
    );
    addAll(
        sources,
        [...interestTop, ...interestNew].map((s) => s._id),
        'interest',
    );
    addAll(sources, [...coEngaged.keys()], 'similar_readers');
    addAll(sources, global.popular, 'popular');
    addAll(sources, global.fresh, 'fresh');
    addAll(sources, global.rising, 'rising');
    return { sources, coEngaged };
}

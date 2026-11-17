// "More like this" under a story: co-likes, shared genre/tags and quality, diversified.

import { Types } from 'mongoose';
import { unstable_cache } from 'next/cache';
import { toPlain } from '@/lib/utils/to-plain';
import connectDB from '@/lib/mongodb';
import Story from '@/lib/models/Story';
import Like from '@/lib/models/Like';
import { CATALOG_TAG, storyTag } from '@/lib/cache-tags';
import { isUserAccessBlocked, sanitizePublicAuthor } from '@/lib/utils/anonymization';
import { diversify, jaccard, normalizeKey, wilsonLowerBound } from '@/lib/utils/feed-ranking';
import { AUTHOR_FIELDS, STORY_FIELDS, oid, str } from './shared';
import type { FeedStoryDoc } from './hydrate';

async function loadRelatedStories(storyId: string, limit: number) {
    await connectDB();
    if (!Types.ObjectId.isValid(storyId)) return [];
    const base = await Story.findById(storyId).select('genre tags author stats').lean();
    if (!base) return [];

    const contentMatch = [
        ...(base.genre ? [{ genre: base.genre }] : []),
        ...(base.tags?.length ? [{ tags: { $in: base.tags } }] : []),
    ];
    const [coLikes, similar] = await Promise.all([
        Like.find({ targetType: 'story', target: base._id }).sort({ createdAt: -1 }).limit(300).select('user').lean(),
        contentMatch.length
            ? Story.find({ status: 'published', _id: { $ne: base._id }, $or: contentMatch })
                  .sort({ 'stats.totalLikes': -1, createdAt: -1 })
                  .limit(40)
                  .select('_id')
                  .lean()
            : [],
    ]);
    const coUsers = [...new Set(coLikes.map((l) => str(l.user)))].map(oid);
    const coRows = coUsers.length
        ? await Like.aggregate<{ _id: Types.ObjectId; co: number }>([
              { $match: { user: { $in: coUsers }, targetType: 'story', target: { $ne: base._id } } },
              { $group: { _id: '$target', co: { $sum: 1 } } },
              { $sort: { co: -1 } },
              { $limit: 40 },
          ])
        : [];
    const co = new Map(coRows.map((r) => [str(r._id), r.co]));

    const ids = [...new Set([...co.keys(), ...similar.map((s) => str(s._id))])];
    if (ids.length === 0) return [];
    const stories = (
        await Story.find({ _id: { $in: ids.map(oid) }, status: 'published' })
            .select(STORY_FIELDS)
            .populate('author', AUTHOR_FIELDS)
            .lean<FeedStoryDoc[]>()
    ).filter((s) => s.author && !isUserAccessBlocked(s.author));

    // Item-to-item cosine on co-likes, plus shared genre/tags for stories too
    // new to have co-likes, plus a Wilson-bounded like rate for quality.
    const baseLikes = Math.max(1, base.stats?.totalLikes || 0);
    const cosine = new Map(
        stories.map((s) => [
            str(s._id),
            (co.get(str(s._id)) || 0) / Math.sqrt(baseLikes * Math.max(1, s.stats?.totalLikes || 0)),
        ]),
    );
    const maxCosine = Math.max(0, ...cosine.values()) || 1;
    const items = stories.map((s) => {
        const content =
            (normalizeKey(s.genre || '') === normalizeKey(base.genre || '') ? 0.4 : 0) +
            0.6 * jaccard(s.tags || [], base.tags || []);
        const quality = wilsonLowerBound(s.stats?.totalLikes || 0, s.stats?.totalReads || 0);
        return {
            id: str(s._id),
            authorId: str(s.author._id),
            genre: s.genre || '',
            tags: s.tags || [],
            score: (0.5 * (cosine.get(str(s._id)) || 0)) / maxCosine + 0.35 * content + 0.15 * Math.min(1, quality * 4),
            isTail: false,
            doc: s,
        };
    });

    return toPlain(
        diversify(items, { lambda: 0.7 })
            .slice(0, limit)
            .map(({ doc }) => {
                const { collaborationSettings: _settings, ...rest } = doc;
                return { ...rest, author: sanitizePublicAuthor(doc.author) };
            }),
    );
}

/**
 * "More like this" for a story page. Viewer-independent, so it is cached per
 * story and purged with it. Throws on DB failure (not cached); callers decide
 * whether that hides the section.
 */
export function getRelatedStories(storyId: string, limit = 4) {
    return unstable_cache(() => loadRelatedStories(storyId, limit), ['related-stories', storyId, String(limit)], {
        revalidate: 900,
        tags: [storyTag(storyId), CATALOG_TAG],
    })();
}

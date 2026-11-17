// "Who to follow": graph neighbours first, then writers the viewer read, then popular writers.

import { Types } from 'mongoose';
import connectDB from '@/lib/mongodb';
import Story from '@/lib/models/Story';
import Like from '@/lib/models/Like';
import Follow from '@/lib/models/Follow';
import User from '@/lib/models/User';
import StoryInteraction from '@/lib/models/StoryInteraction';
import { getPublicUserVisibilityFilter } from '@/lib/utils/anonymization';
import type { Rng } from '@/lib/utils/feed-ranking';
import { MAX_FOLLOWING, oid, str, type FeedViewer } from './shared';
import { publicUsernames } from './rank';
import type { CountRow } from './hydrate';

export interface FollowSuggestion {
    _id: string;
    username: string;
    displayName: string;
    avatar?: string;
    isFollowing: false;
    reason: string;
}

/**
 * Accounts worth following, most personal evidence first: people followed by
 * people you follow (X's graph-based candidates), writers of stories you
 * engaged with, then writers of the most-liked stories. A little noise keeps
 * the short list rotating between visits.
 */
export async function suggestFollows(
    viewer: FeedViewer | null,
    limit = 5,
    rng: Rng = Math.random,
): Promise<FollowSuggestion[]> {
    await connectDB();
    const viewerId = viewer ? oid(viewer._id) : null;
    const following = viewerId
        ? (await Follow.find({ follower: viewerId }).select('following').limit(MAX_FOLLOWING).lean()).map(
              (f) => f.following,
          )
        : [];
    const excluded = new Set<string>([
        ...(viewerId ? [str(viewerId)] : []),
        ...following.map(str),
        ...((viewer?.mutedAuthors || []) as unknown[]).map(str),
    ]);
    const excludedIds = [...excluded].map(oid);

    const [graph, likedStories, readStories, popular] = await Promise.all([
        following.length
            ? Follow.aggregate<{ _id: Types.ObjectId; mutuals: number; via: Types.ObjectId[] }>([
                  { $match: { follower: { $in: following.slice(0, 500) }, following: { $nin: excludedIds } } },
                  { $group: { _id: '$following', mutuals: { $sum: 1 }, via: { $push: '$follower' } } },
                  { $sort: { mutuals: -1 } },
                  { $limit: 30 },
                  { $project: { mutuals: 1, via: { $slice: ['$via', 3] } } },
              ])
            : [],
        viewerId
            ? Like.find({ user: viewerId, targetType: 'story' })
                  .sort({ createdAt: -1 })
                  .limit(50)
                  .select('target')
                  .lean()
            : [],
        viewerId
            ? StoryInteraction.find({ user: viewerId, lastReadAt: { $ne: null } })
                  .sort({ lastReadAt: -1 })
                  .limit(50)
                  .select('story')
                  .lean()
            : [],
        Story.find({ status: 'published' })
            .sort({ 'stats.totalLikes': -1, 'stats.totalReads': -1 })
            .limit(30)
            .select('author')
            .lean(),
    ]);

    const engagedStoryIds = [...likedStories.map((l) => l.target), ...readStories.map((r) => r.story)];
    const engagedAuthors = new Map<string, number>();
    if (engagedStoryIds.length) {
        const rows = await Story.find({ _id: { $in: engagedStoryIds } })
            .select('author')
            .lean();
        for (const row of rows) {
            const key = str(row.author);
            engagedAuthors.set(key, (engagedAuthors.get(key) || 0) + 1);
        }
    }

    const graphBy = new Map(graph.map((g) => [str(g._id), g]));
    const popularAuthors = new Set(popular.map((s) => str(s.author)));
    const candidateIds = [...new Set([...graphBy.keys(), ...engagedAuthors.keys(), ...popularAuthors])].filter(
        (id) => !excluded.has(id),
    );
    if (candidateIds.length === 0) return [];

    const [users, followerRows] = await Promise.all([
        User.find({ _id: { $in: candidateIds.map(oid) }, ...getPublicUserVisibilityFilter() })
            .select('_id username displayName avatar')
            .lean(),
        Follow.aggregate<CountRow>([
            { $match: { following: { $in: candidateIds.map(oid) } } },
            { $group: { _id: '$following', n: { $sum: 1 } } },
        ]),
    ]);
    const followersBy = new Map(followerRows.map((r) => [str(r._id), r.n]));
    const viaNames = await publicUsernames([...new Set(graph.flatMap((g) => g.via.map(str)))]);

    const scored = users.map((user) => {
        const id = str(user._id);
        const g = graphBy.get(id);
        const mutuals = g?.mutuals || 0;
        const engaged = engagedAuthors.get(id) || 0;
        const score =
            3 * mutuals +
            2 * Math.min(engaged, 3) +
            0.5 * Math.log1p(followersBy.get(id) || 0) +
            (popularAuthors.has(id) ? 0.5 : 0) +
            0.3 * rng();
        const via = g ? g.via.map((v) => viaNames.get(str(v))).find(Boolean) : null;
        const reason =
            mutuals > 0
                ? via
                    ? `Followed by @${via}${mutuals > 1 ? ` and ${mutuals - 1} other${mutuals > 2 ? 's' : ''} you follow` : ''}`
                    : `Followed by ${mutuals} ${mutuals === 1 ? 'person' : 'people'} you follow`
                : engaged > 0
                  ? 'You’ve read their stories'
                  : 'Popular writer on Kostry';
        return {
            score,
            suggestion: {
                _id: id,
                username: user.username,
                displayName: user.displayName,
                avatar: user.avatar,
                isFollowing: false as const,
                reason,
            },
        };
    });

    return scored
        .sort((a, b) => b.score - a.score)
        .slice(0, limit)
        .map((s) => s.suggestion);
}

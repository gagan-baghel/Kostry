// Stage 3 — hydration: the counts, read-through, momentum and social proof each candidate is scored on.

import { Types } from 'mongoose';
import Story, { type IStory } from '@/lib/models/Story';
import Chapter from '@/lib/models/Chapter';
import Like from '@/lib/models/Like';
import Bookmark from '@/lib/models/Bookmark';
import Follow from '@/lib/models/Follow';
import Report from '@/lib/models/Report';
import StoryInteraction from '@/lib/models/StoryInteraction';
import { isUserAccessBlocked, type ModeratedUser } from '@/lib/utils/anonymization';
import type { StorySignals } from '@/lib/utils/feed-ranking';
import { AUTHOR_FIELDS, DAY_MS, PUBLIC_BRANCHES, STORY_FIELDS, oid, str } from './shared';
import type { ViewerContext } from './viewer-context';

/** A published story as hydrated for ranking, with its author populated. */
export interface FeedStoryDoc {
    _id: Types.ObjectId;
    title: string;
    slug: string;
    description: string;
    genre: string;
    tags: string[];
    stats: IStory['stats'];
    createdAt: Date;
    updatedAt: Date;
    author: ModeratedUser & { _id: Types.ObjectId };
    collaborationSettings?: { allowContributions?: boolean };
}

/** The viewer's serve history for one story (impression fatigue and page de-duplication). */
interface ServedInteraction {
    story: Types.ObjectId;
    servedCount?: number;
    servedWindowStart?: Date | null;
    lastServedAt?: Date | null;
}

export interface Candidate {
    doc: FeedStoryDoc;
    signals: StorySignals;
    followedLikers: string[];
    followedContributors: string[];
    interaction: ServedInteraction | null;
}

type ChapterActivityRow = {
    _id: { story: Types.ObjectId; author: Types.ObjectId };
    n: number;
    last: Date;
    recent: number;
};
export type CountRow = { _id: Types.ObjectId; n: number };

export async function hydrate(ids: string[], now: number, viewer?: ViewerContext): Promise<Candidate[]> {
    if (ids.length === 0) return [];
    const oids = ids.map(oid);
    const weekAgo = new Date(now - 7 * DAY_MS);
    const following = viewer?.following ?? [];

    const [stories, chapterRows, bookmarkRows, readRows, reportRows, recentLikeRows, followedLikes, interactions] =
        await Promise.all([
            Story.find({ _id: { $in: oids }, status: 'published' })
                .select(STORY_FIELDS)
                .populate('author', AUTHOR_FIELDS)
                .lean<FeedStoryDoc[]>(),
            Chapter.aggregate<ChapterActivityRow>([
                { $match: { story: { $in: oids }, branchType: { $in: PUBLIC_BRANCHES }, isArchived: { $ne: true } } },
                {
                    $group: {
                        _id: { story: '$story', author: '$author' },
                        n: { $sum: 1 },
                        last: { $max: '$createdAt' },
                        recent: { $sum: { $cond: [{ $gte: ['$createdAt', weekAgo] }, 1, 0] } },
                    },
                },
            ]),
            Bookmark.aggregate<CountRow>([
                { $match: { targetType: 'story', target: { $in: oids } } },
                { $group: { _id: '$target', n: { $sum: 1 } } },
            ]),
            // Read-through: of the signed-in readers who opened a story, how many
            // kept reading (stayed with a chapter, or went on to a second one).
            StoryInteraction.aggregate<{ _id: Types.ObjectId; readers: number; deep: number }>([
                { $match: { story: { $in: oids }, $or: [{ views: { $gt: 0 } }, { chapterReads: { $gt: 0 } }] } },
                {
                    $group: {
                        _id: '$story',
                        readers: { $sum: 1 },
                        deep: {
                            $sum: { $cond: [{ $or: [{ $gt: ['$dwells', 0] }, { $gte: ['$chapterReads', 2] }] }, 1, 0] },
                        },
                    },
                },
            ]),
            Report.aggregate<{ _id: Types.ObjectId; reporters: unknown[] }>([
                {
                    $match: {
                        subjectType: 'story',
                        subjectId: { $in: oids },
                        state: { $in: ['open', 'triage', 'investigation'] },
                    },
                },
                { $group: { _id: '$subjectId', reporters: { $addToSet: '$reporterUserId' } } },
            ]),
            Like.aggregate<CountRow>([
                { $match: { targetType: 'story', target: { $in: oids }, createdAt: { $gte: weekAgo } } },
                { $group: { _id: '$target', n: { $sum: 1 } } },
            ]),
            following.length
                ? Like.find({ targetType: 'story', target: { $in: oids }, user: { $in: following } })
                      .select('user target')
                      .limit(2000)
                      .lean()
                : [],
            viewer
                ? StoryInteraction.find({ user: viewer.id, story: { $in: oids } })
                      .select('story servedCount servedWindowStart lastServedAt')
                      .lean<ServedInteraction[]>()
                : [],
        ]);

    const live = stories.filter((s) => s.author && !isUserAccessBlocked(s.author));
    const authorIds = [...new Set(live.map((s) => str(s.author._id)))].map(oid);
    const followerRows = authorIds.length
        ? await Follow.aggregate<CountRow>([
              { $match: { following: { $in: authorIds } } },
              { $group: { _id: '$following', n: { $sum: 1 } } },
          ])
        : [];

    const count = <T extends { _id: unknown }>(rows: T[]) => new Map(rows.map((r) => [str(r._id), r]));
    const bookmarksBy = count(bookmarkRows);
    const readsBy = count(readRows);
    const reportsBy = count(reportRows);
    const recentLikesBy = count(recentLikeRows);
    const followersBy = count(followerRows);
    const interactionBy = new Map(interactions.map((i) => [str(i.story), i]));
    const chaptersBy = new Map<string, ChapterActivityRow[]>();
    for (const row of chapterRows) {
        const key = str(row._id.story);
        if (!chaptersBy.has(key)) chaptersBy.set(key, []);
        chaptersBy.get(key)!.push(row);
    }
    const likersBy = new Map<string, string[]>();
    for (const like of followedLikes) {
        const key = str(like.target);
        if (!likersBy.has(key)) likersBy.set(key, []);
        likersBy.get(key)!.push(str(like.user));
    }

    return live.map((doc) => {
        const id = str(doc._id);
        const authorId = str(doc.author._id);
        const chapters = chaptersBy.get(id) || [];
        const contributorRows = chapters.filter((row) => str(row._id.author) !== authorId);
        const lastChapterAt = chapters.reduce((acc, row) => Math.max(acc, new Date(row.last).getTime()), 0);
        const createdAt = new Date(doc.createdAt).getTime();
        const reads = readsBy.get(id);
        const signals: StorySignals = {
            id,
            authorId,
            genre: doc.genre || '',
            tags: doc.tags || [],
            reads: doc.stats?.totalReads || 0,
            likes: doc.stats?.totalLikes || 0,
            bookmarks: bookmarksBy.get(id)?.n || 0,
            contributions: contributorRows.reduce((acc, row) => acc + row.n, 0),
            readers: reads?.readers || 0,
            deepReaders: reads?.deep || 0,
            recentChapters: chapters.reduce((acc, row) => acc + row.recent, 0),
            recentLikes: recentLikesBy.get(id)?.n || 0,
            createdAt,
            lastActivityAt: Math.max(createdAt, lastChapterAt),
            openForContributions: doc.collaborationSettings?.allowContributions !== false,
            authorFollowers: followersBy.get(authorId)?.n || 0,
            openReports: (reportsBy.get(id)?.reporters || []).filter(Boolean).length,
        };
        return {
            doc,
            signals,
            followedLikers: (likersBy.get(id) || []).filter((u) => u !== viewer?.idStr),
            followedContributors: contributorRows
                .map((row) => str(row._id.author))
                .filter((u) => viewer?.followingSet.has(u) && u !== viewer?.idStr),
            interaction: interactionBy.get(id) || null,
        };
    });
}

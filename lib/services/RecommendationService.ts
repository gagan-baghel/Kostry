import { Types } from 'mongoose';
import { unstable_cache } from 'next/cache';
import connectDB from '@/lib/mongodb';
import Story from '@/lib/models/Story';
import Chapter from '@/lib/models/Chapter';
import Like from '@/lib/models/Like';
import Bookmark from '@/lib/models/Bookmark';
import Comment from '@/lib/models/Comment';
import Follow from '@/lib/models/Follow';
import Report from '@/lib/models/Report';
import User from '@/lib/models/User';
import StoryInteraction from '@/lib/models/StoryInteraction';
import { EngagementService } from '@/lib/services/EngagementService';
import { getPublicUserVisibilityFilter, isUserAccessBlocked, sanitizePublicAuthor } from '@/lib/utils/anonymization';
import { CATALOG_TAG, storyTag } from '@/lib/cache-tags';
import {
    NO_VIEWER,
    affinity,
    buildInterestProfile,
    computePriors,
    decodeFeedCursor,
    diversify,
    encodeFeedCursor,
    engagementPoints,
    jaccard,
    markLongTail,
    normalizeKey,
    pickReason,
    scoreStory,
    topInterests,
    wilsonLowerBound,
    type EngagementEntry,
    type InterestProfile,
    type RankItem,
    type Rng,
    type StorySignals,
    type ViewerSignals,
} from '@/lib/utils/feed-ranking';

/**
 * Kostry's recommendation engine: the For You feed, "More like this" under a
 * story, and "Who to follow".
 *
 * The For You pipeline mirrors X's home mixer, one stage per step:
 *
 *   1. Query hydration   — who the viewer follows, what they liked, saved,
 *                          read, wrote and commented on, what they dismissed.
 *   2. Candidate sources — in-network (stories by and branched by people they
 *                          follow), interest (their genres/tags), similar
 *                          readers (item-to-item co-likes), popular, fresh,
 *                          and rising (most new chapters this week).
 *   3. Hydration         — counts, read-through, momentum, social proof.
 *   4. Filters           — own stories, muted/banned authors, dismissed or
 *                          reported stories, anything already served this
 *                          session.
 *   5. Scoring           — Σ weight × P(action), see feed-ranking.ts.
 *   6. Selection         — diversity re-rank, then the page.
 *   7. Side effects      — the page is recorded as served, which is what the
 *                          next page and feedback fatigue read back.
 *
 * Signed-out visitors get the same pipeline without a viewer: a cached,
 * deterministic ranking of the popular, fresh and rising sources.
 */

const DAY_MS = 86_400_000;
const STORY_FIELDS = 'title slug description genre tags stats createdAt updatedAt author collaborationSettings';
const AUTHOR_FIELDS = 'username displayName avatar moderation role visibility';
// `as const` keeps the enum literals Mongoose types the branchType filter against.
const PUBLIC_BRANCHES = ['canonical', 'fanfiction'] as const;
const FATIGUE_WINDOW_MS = 7 * DAY_MS;
const MAX_FOLLOWING = 2000;
/** Pages per feed session; past this the pool is thin and the feed ends. */
export const MAX_FEED_PAGES = 10;
const PUBLIC_POOL_SIZE = 120;

type Source = 'network' | 'network_branch' | 'interest' | 'similar_readers' | 'popular' | 'fresh' | 'rising';

function toPlain<T>(value: T): T {
    return JSON.parse(JSON.stringify(value));
}

const oid = (id: unknown) => new Types.ObjectId(String(id));
const str = (id: unknown) => String(id);

// ---------------------------------------------------------------------------
// 1. Query hydration
// ---------------------------------------------------------------------------

interface ViewerContext {
    id: Types.ObjectId;
    idStr: string;
    following: Types.ObjectId[];
    followingSet: Set<string>;
    muted: Set<string>;
    notInterested: Set<string>;
    reported: Set<string>;
    /** Story → last time the viewer read, liked, saved, wrote in or commented on it. */
    seenAt: Map<string, number>;
    /** Stories the viewer explicitly liked or saved: seeds for co-engagement. */
    seeds: Types.ObjectId[];
    profile: InterestProfile;
    /** Stored spellings of the viewer's top genres and tags, for indexed lookups. */
    topGenres: string[];
    topTags: string[];
    isWriter: boolean;
}

async function loadViewerContext(viewer: any, now: number): Promise<ViewerContext> {
    const id = oid(viewer._id);
    const [follows, storyLikes, chapterLikes, bookmarks, reads, dismissed, reports, comments, written] = await Promise.all([
        Follow.find({ follower: id }).select('following').limit(MAX_FOLLOWING).lean(),
        Like.find({ user: id, targetType: 'story' }).sort({ createdAt: -1 }).limit(100).select('target createdAt').lean(),
        Like.find({ user: id, targetType: 'chapter' }).sort({ createdAt: -1 }).limit(100).select('target createdAt').lean(),
        Bookmark.find({ user: id, targetType: 'story' }).sort({ createdAt: -1 }).limit(100).select('target createdAt').lean(),
        StoryInteraction.find({ user: id, lastReadAt: { $ne: null } })
            .sort({ lastReadAt: -1 }).limit(100).select('story lastReadAt chapterReads dwells').lean(),
        StoryInteraction.find({ user: id, notInterestedAt: { $type: 'date' } })
            .sort({ notInterestedAt: -1 }).limit(500).select('story notInterestedAt').lean(),
        Report.find({ reporterUserId: id, subjectType: 'story' }).sort({ createdAt: -1 }).limit(500).select('subjectId').lean(),
        Comment.find({ author: id, targetType: { $in: ['story', 'chapter'] } })
            .sort({ createdAt: -1 }).limit(50).select('targetType targetId createdAt').lean(),
        Chapter.find({ author: id }).sort({ createdAt: -1 }).limit(50).select('story createdAt').lean(),
    ]);

    // Chapter-level signals count toward the story they belong to.
    const chapterIds = [
        ...chapterLikes.map((l: any) => l.target),
        ...comments.filter((c: any) => c.targetType === 'chapter').map((c: any) => c.targetId),
    ];
    const chapterStory = new Map<string, string>();
    if (chapterIds.length > 0) {
        const rows = await Chapter.find({ _id: { $in: chapterIds } }).select('story').lean();
        for (const row of rows as any[]) chapterStory.set(str(row._id), str(row.story));
    }

    const signals: { story: string; weight: number; at: number }[] = [];
    const at = (value: unknown) => new Date(value as string).getTime() || now;
    for (const l of storyLikes as any[]) signals.push({ story: str(l.target), weight: 3, at: at(l.createdAt) });
    for (const l of chapterLikes as any[]) {
        const story = chapterStory.get(str(l.target));
        if (story) signals.push({ story, weight: 2, at: at(l.createdAt) });
    }
    for (const b of bookmarks as any[]) signals.push({ story: str(b.target), weight: 4, at: at(b.createdAt) });
    for (const r of reads as any[]) {
        const depth = 1 + Math.min(2, Math.log2(1 + (r.chapterReads || 0))) + (r.dwells > 0 ? 1 : 0);
        signals.push({ story: str(r.story), weight: depth, at: at(r.lastReadAt) });
    }
    for (const c of comments as any[]) {
        const story = c.targetType === 'story' ? str(c.targetId) : chapterStory.get(str(c.targetId));
        if (story) signals.push({ story, weight: 3, at: at(c.createdAt) });
    }
    for (const w of written as any[]) signals.push({ story: str(w.story), weight: 5, at: at(w.createdAt) });

    const seenAt = new Map<string, number>();
    for (const s of signals) seenAt.set(s.story, Math.max(seenAt.get(s.story) || 0, s.at));

    const notInterested = new Set((dismissed as any[]).map((d) => str(d.story)));
    const negative = (dismissed as any[]).map((d) => ({ story: str(d.story), weight: -4, at: at(d.notInterestedAt) }));

    // Genre, tags and author of everything engaged with, to build the profile.
    const engagedIds = [...new Set([...signals, ...negative].map((s) => s.story))];
    const engagedStories = engagedIds.length > 0
        ? await Story.find({ _id: { $in: engagedIds.map(oid) } }).select('genre tags author').lean()
        : [];
    const meta = new Map((engagedStories as any[]).map((s) => [str(s._id), s]));
    const entries: EngagementEntry[] = [];
    for (const s of [...signals, ...negative]) {
        const story = meta.get(s.story);
        if (!story) continue;
        entries.push({ genre: story.genre || '', tags: story.tags || [], authorId: str(story.author), weight: s.weight, at: s.at });
    }
    const profile = buildInterestProfile(entries, now);
    const top = topInterests(profile);
    const topGenres = new Set<string>();
    const topTags = new Set<string>();
    for (const entry of entries) {
        if (top.genres.includes(normalizeKey(entry.genre))) topGenres.add(entry.genre);
        for (const tag of entry.tags) if (top.tags.includes(normalizeKey(tag))) topTags.add(tag);
    }

    const following = (follows as any[]).map((f) => f.following as Types.ObjectId);
    return {
        id,
        idStr: str(id),
        following,
        followingSet: new Set(following.map(str)),
        muted: new Set((viewer.mutedAuthors || []).map(str)),
        notInterested,
        reported: new Set((reports as any[]).map((r) => str(r.subjectId))),
        seenAt,
        seeds: [...new Set([...storyLikes, ...bookmarks].map((x: any) => str(x.target)))].slice(0, 50).map(oid),
        profile,
        topGenres: [...topGenres],
        topTags: [...topTags],
        isWriter: written.length > 0,
    };
}

// ---------------------------------------------------------------------------
// 2. Candidate sources
// ---------------------------------------------------------------------------

type Sources = Map<string, Set<Source>>;

function addAll(sources: Sources, ids: unknown[], source: Source) {
    for (const id of ids) {
        const key = str(id);
        if (!sources.has(key)) sources.set(key, new Set());
        sources.get(key)!.add(source);
    }
}

/** Shared by the personalised and public feeds. */
async function globalSources(now: number, sizes = { popular: 40, fresh: 40, rising: 40 }) {
    const [popular, fresh, rising] = await Promise.all([
        Story.find({ status: 'published' })
            .sort({ 'stats.totalLikes': -1, 'stats.totalReads': -1, createdAt: -1 })
            .limit(sizes.popular).select('_id').lean(),
        Story.find({ status: 'published', createdAt: { $gte: new Date(now - 21 * DAY_MS) } })
            .sort({ createdAt: -1 }).limit(sizes.fresh).select('_id').lean(),
        Chapter.aggregate([
            { $match: { createdAt: { $gte: new Date(now - 7 * DAY_MS) }, branchType: { $in: PUBLIC_BRANCHES }, isArchived: { $ne: true } } },
            { $group: { _id: '$story', n: { $sum: 1 } } },
            { $sort: { n: -1 } },
            { $limit: sizes.rising },
        ]),
    ]);
    return {
        popular: popular.map((s: any) => s._id),
        fresh: fresh.map((s: any) => s._id),
        rising: rising.map((r: any) => r._id),
    };
}

/**
 * The personalised feed's copy of the global pools. They are the same for
 * every viewer, so one computation serves every signed-in feed request for a
 * minute instead of re-running the rising-stories aggregation on every page of
 * every scroll. Ids come back as strings on a cache hit; `str()` takes both.
 */
const cachedGlobalSources = unstable_cache(
    () => globalSources(Date.now()),
    ['for-you-global-sources'],
    { revalidate: 60, tags: [CATALOG_TAG] }
);

/**
 * "Readers who liked what you liked also liked": the people who liked the
 * viewer's seeds, and what else they liked, counted per story. Normalised by
 * popularity later, so a story everyone likes doesn't win by default.
 */
async function coEngagedStories(seeds: Types.ObjectId[], exclude: Types.ObjectId): Promise<Map<string, number>> {
    if (seeds.length === 0) return new Map();
    const coLikes = await Like.find({ targetType: 'story', target: { $in: seeds }, user: { $ne: exclude } })
        .sort({ createdAt: -1 }).limit(500).select('user').lean();
    const coUsers = [...new Set(coLikes.map((l: any) => str(l.user)))].slice(0, 150).map(oid);
    if (coUsers.length === 0) return new Map();
    const rows = await Like.aggregate([
        { $match: { user: { $in: coUsers }, targetType: 'story', target: { $nin: seeds } } },
        { $group: { _id: '$target', co: { $sum: 1 } } },
        { $sort: { co: -1 } },
        { $limit: 80 },
    ]);
    return new Map(rows.map((r: any) => [str(r._id), r.co as number]));
}

async function retrieveCandidates(ctx: ViewerContext, now: number) {
    const published = { status: 'published' as const };
    const interestFilter = [
        ...(ctx.topGenres.length ? [{ genre: { $in: ctx.topGenres } }] : []),
        ...(ctx.topTags.length ? [{ tags: { $in: ctx.topTags } }] : []),
    ];
    const hasFollowing = ctx.following.length > 0;

    const [network, networkBranches, interestTop, interestNew, coEngaged, global] = await Promise.all([
        hasFollowing
            ? Story.find({ ...published, author: { $in: ctx.following } }).sort({ createdAt: -1 }).limit(60).select('_id').lean()
            : [],
        hasFollowing
            ? Chapter.find({
                author: { $in: ctx.following },
                branchType: { $in: PUBLIC_BRANCHES },
                isArchived: { $ne: true },
                createdAt: { $gte: new Date(now - 30 * DAY_MS) },
            }).sort({ createdAt: -1 }).limit(200).select('story').lean()
            : [],
        interestFilter.length
            ? Story.find({ ...published, $or: interestFilter }).sort({ 'stats.totalLikes': -1, createdAt: -1 }).limit(80).select('_id').lean()
            : [],
        interestFilter.length
            ? Story.find({ ...published, $or: interestFilter }).sort({ createdAt: -1 }).limit(40).select('_id').lean()
            : [],
        coEngagedStories(ctx.seeds, ctx.id),
        cachedGlobalSources(),
    ]);

    const sources: Sources = new Map();
    addAll(sources, network.map((s: any) => s._id), 'network');
    addAll(sources, networkBranches.map((c: any) => c.story), 'network_branch');
    addAll(sources, [...interestTop, ...interestNew].map((s: any) => s._id), 'interest');
    addAll(sources, [...coEngaged.keys()], 'similar_readers');
    addAll(sources, global.popular, 'popular');
    addAll(sources, global.fresh, 'fresh');
    addAll(sources, global.rising, 'rising');
    return { sources, coEngaged };
}

// ---------------------------------------------------------------------------
// 3. Hydration
// ---------------------------------------------------------------------------

interface Candidate {
    doc: any;
    signals: StorySignals;
    followedLikers: string[];
    followedContributors: string[];
    interaction: any | null;
}

async function hydrate(ids: string[], now: number, viewer?: ViewerContext): Promise<Candidate[]> {
    if (ids.length === 0) return [];
    const oids = ids.map(oid);
    const weekAgo = new Date(now - 7 * DAY_MS);
    const following = viewer?.following ?? [];

    const [stories, chapterRows, bookmarkRows, readRows, reportRows, recentLikeRows, followedLikes, interactions] = await Promise.all([
        Story.find({ _id: { $in: oids }, status: 'published' }).select(STORY_FIELDS).populate('author', AUTHOR_FIELDS).lean(),
        Chapter.aggregate([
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
        Bookmark.aggregate([
            { $match: { targetType: 'story', target: { $in: oids } } },
            { $group: { _id: '$target', n: { $sum: 1 } } },
        ]),
        // Read-through: of the signed-in readers who opened a story, how many
        // kept reading (stayed with a chapter, or went on to a second one).
        StoryInteraction.aggregate([
            { $match: { story: { $in: oids }, $or: [{ views: { $gt: 0 } }, { chapterReads: { $gt: 0 } }] } },
            {
                $group: {
                    _id: '$story',
                    readers: { $sum: 1 },
                    deep: { $sum: { $cond: [{ $or: [{ $gt: ['$dwells', 0] }, { $gte: ['$chapterReads', 2] }] }, 1, 0] } },
                },
            },
        ]),
        Report.aggregate([
            { $match: { subjectType: 'story', subjectId: { $in: oids }, state: { $in: ['open', 'triage', 'investigation'] } } },
            { $group: { _id: '$subjectId', reporters: { $addToSet: '$reporterUserId' } } },
        ]),
        Like.aggregate([
            { $match: { targetType: 'story', target: { $in: oids }, createdAt: { $gte: weekAgo } } },
            { $group: { _id: '$target', n: { $sum: 1 } } },
        ]),
        following.length
            ? Like.find({ targetType: 'story', target: { $in: oids }, user: { $in: following } }).select('user target').limit(2000).lean()
            : [],
        viewer
            ? StoryInteraction.find({ user: viewer.id, story: { $in: oids } })
                .select('story servedCount servedWindowStart lastServedAt').lean()
            : [],
    ]);

    const live = (stories as any[]).filter((s) => s.author && !isUserAccessBlocked(s.author));
    const authorIds = [...new Set(live.map((s) => str(s.author._id)))].map(oid);
    const followerRows = authorIds.length
        ? await Follow.aggregate([
            { $match: { following: { $in: authorIds } } },
            { $group: { _id: '$following', n: { $sum: 1 } } },
        ])
        : [];

    const count = (rows: any[]) => new Map(rows.map((r) => [str(r._id), r]));
    const bookmarksBy = count(bookmarkRows);
    const readsBy = count(readRows);
    const reportsBy = count(reportRows);
    const recentLikesBy = count(recentLikeRows);
    const followersBy = count(followerRows);
    const interactionBy = new Map((interactions as any[]).map((i) => [str(i.story), i]));
    const chaptersBy = new Map<string, any[]>();
    for (const row of chapterRows as any[]) {
        const key = str(row._id.story);
        if (!chaptersBy.has(key)) chaptersBy.set(key, []);
        chaptersBy.get(key)!.push(row);
    }
    const likersBy = new Map<string, string[]>();
    for (const like of followedLikes as any[]) {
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

// ---------------------------------------------------------------------------
// 5–6. Scoring and selection
// ---------------------------------------------------------------------------

interface Ranked extends RankItem {
    candidate: Candidate;
    viewer: ViewerSignals;
}

function rank(candidates: Candidate[], viewerFor: (c: Candidate) => ViewerSignals, now: number, rng?: Rng): Ranked[] {
    if (candidates.length === 0) return [];
    const priors = computePriors(candidates.map((c) => c.signals));
    const maxPoints = Math.max(...candidates.map((c) => engagementPoints(c.signals)));
    const scored = candidates.map((candidate) => {
        const viewer = viewerFor(candidate);
        return {
            id: candidate.signals.id,
            authorId: candidate.signals.authorId,
            genre: candidate.signals.genre,
            tags: candidate.signals.tags,
            score: scoreStory(candidate.signals, viewer, { now, priors, maxPoints, rng }),
            points: engagementPoints(candidate.signals),
            candidate,
            viewer,
        };
    });
    return diversify(markLongTail(scored));
}

/** Public usernames for the social-proof line; hidden accounts are never named. */
async function publicUsernames(ids: string[]): Promise<Map<string, string>> {
    if (ids.length === 0) return new Map();
    const users = await User.find({ _id: { $in: ids.map(oid) }, ...getPublicUserVisibilityFilter() })
        .select('username').lean();
    return new Map((users as any[]).map((u) => [str(u._id), u.username]));
}

function present(item: Ranked, sources: Set<Source> | undefined, names: Map<string, string>, ctx: ViewerContext | null, now: number) {
    const { candidate, viewer } = item;
    const firstNamed = (ids: string[]) => ids.map((id) => names.get(id)).find(Boolean) || null;
    const matchedTag = ctx
        ? candidate.signals.tags.find((tag) => (ctx.profile.tags.get(normalizeKey(tag)) || 0) > 0) || null
        : null;
    const matchedGenre = ctx && (ctx.profile.genres.get(normalizeKey(candidate.signals.genre)) || 0) > 0
        ? candidate.signals.genre
        : null;
    const { collaborationSettings: _settings, ...doc } = candidate.doc;
    return {
        ...doc,
        author: sanitizePublicAuthor(candidate.doc.author),
        reason: pickReason({
            story: candidate.signals,
            viewer,
            now,
            contributorName: firstNamed(candidate.followedContributors),
            likerName: firstNamed(candidate.followedLikers),
            matchedGenre,
            matchedTag,
            // "Trending" only for the popular head; in a small catalogue every
            // story comes through the popular source.
            fromPopularSource: (sources?.has('popular') ?? false) && !item.isTail,
            isOwn: ctx !== null && candidate.signals.authorId === ctx.idStr,
        }),
    };
}

// ---------------------------------------------------------------------------
// For You
// ---------------------------------------------------------------------------

export interface FeedPage {
    stories: any[];
    nextCursor: string | null;
}

/**
 * One page of the viewer's For You feed. Signed-out viewers get the public
 * ranking. Recording the page as served happens before returning, so the next
 * page request — which excludes everything served this session — cannot race
 * it.
 */
export async function getForYouPage(viewer: any | null, opts: { limit: number; cursor?: string | null; rng?: Rng }): Promise<FeedPage> {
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
        const unengagedServes = windowStart > now - FATIGUE_WINDOW_MS && !engagedSinceServed
            ? c.interaction?.servedCount || 0
            : 0;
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
    if (candidates.length < opts.limit) ranked.push(...rank(ownStories, viewerFor, now, rng));
    const pageItems = ranked.slice(0, opts.limit);
    if (pageItems.length === 0) return { stories: [], nextCursor: null };

    const pageIds = pageItems.map((item) => item.id);
    const [names, flags] = await Promise.all([
        publicUsernames([...new Set(pageItems.flatMap((i) => [...i.candidate.followedContributors, ...i.candidate.followedLikers]))]),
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
                    update: [{
                        $set: {
                            servedCount: { $cond: [windowOpen, { $add: [{ $ifNull: ['$servedCount', 0] }, 1] }, 1] },
                            servedWindowStart: { $cond: [windowOpen, '$servedWindowStart', at] },
                            lastServedAt: at,
                            views: { $ifNull: ['$views', 0] },
                            chapterReads: { $ifNull: ['$chapterReads', 0] },
                            dwells: { $ifNull: ['$dwells', 0] },
                            createdAt: { $ifNull: ['$createdAt', at] },
                            updatedAt: at,
                        },
                    }],
                    upsert: true,
                },
            })),
            { ordered: false }
        );
    } catch (error) {
        // Losing an impression only weakens fatigue and page de-duplication
        // (the client also de-duplicates); it must not fail the feed.
        console.error('recordServed failed:', error);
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
    return toPlain(ranked.map((item) => ({
        ...present(item, sources.get(item.id), names, null, now),
        isLiked: false,
        isBookmarked: false,
    })));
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

// ---------------------------------------------------------------------------
// Signals written by the rest of the app
// ---------------------------------------------------------------------------

export type ReadSignal = 'view' | 'chapter' | 'dwell';

export async function recordReadSignal(userId: unknown, storyId: unknown, kind: ReadSignal) {
    const field = kind === 'view' ? 'views' : kind === 'chapter' ? 'chapterReads' : 'dwells';
    await StoryInteraction.updateOne(
        { user: oid(userId), story: oid(storyId) },
        { $inc: { [field]: 1 }, $set: { lastReadAt: new Date() } },
        { upsert: true }
    );
}

export async function setNotInterested(userId: unknown, storyId: unknown, value: boolean) {
    await StoryInteraction.updateOne(
        { user: oid(userId), story: oid(storyId) },
        { $set: { notInterestedAt: value ? new Date() : null } },
        { upsert: value }
    );
}

// ---------------------------------------------------------------------------
// More like this
// ---------------------------------------------------------------------------

async function loadRelatedStories(storyId: string, limit: number) {
    await connectDB();
    if (!Types.ObjectId.isValid(storyId)) return [];
    const base: any = await Story.findById(storyId).select('genre tags author stats').lean();
    if (!base) return [];

    const contentMatch = [
        ...(base.genre ? [{ genre: base.genre }] : []),
        ...(base.tags?.length ? [{ tags: { $in: base.tags } }] : []),
    ];
    const [coLikes, similar] = await Promise.all([
        Like.find({ targetType: 'story', target: base._id }).sort({ createdAt: -1 }).limit(300).select('user').lean(),
        contentMatch.length
            ? Story.find({ status: 'published', _id: { $ne: base._id }, $or: contentMatch })
                .sort({ 'stats.totalLikes': -1, createdAt: -1 }).limit(40).select('_id').lean()
            : [],
    ]);
    const coUsers = [...new Set(coLikes.map((l: any) => str(l.user)))].map(oid);
    const coRows = coUsers.length
        ? await Like.aggregate([
            { $match: { user: { $in: coUsers }, targetType: 'story', target: { $ne: base._id } } },
            { $group: { _id: '$target', co: { $sum: 1 } } },
            { $sort: { co: -1 } },
            { $limit: 40 },
        ])
        : [];
    const co = new Map(coRows.map((r: any) => [str(r._id), r.co as number]));

    const ids = [...new Set([...co.keys(), ...similar.map((s: any) => str(s._id))])];
    if (ids.length === 0) return [];
    const stories = (await Story.find({ _id: { $in: ids.map(oid) }, status: 'published' })
        .select(STORY_FIELDS).populate('author', AUTHOR_FIELDS).lean() as any[])
        .filter((s) => s.author && !isUserAccessBlocked(s.author));

    // Item-to-item cosine on co-likes, plus shared genre/tags for stories too
    // new to have co-likes, plus a Wilson-bounded like rate for quality.
    const baseLikes = Math.max(1, base.stats?.totalLikes || 0);
    const cosine = new Map(stories.map((s) => [
        str(s._id),
        (co.get(str(s._id)) || 0) / Math.sqrt(baseLikes * Math.max(1, s.stats?.totalLikes || 0)),
    ]));
    const maxCosine = Math.max(0, ...cosine.values()) || 1;
    const items = stories.map((s) => {
        const content = (normalizeKey(s.genre || '') === normalizeKey(base.genre || '') ? 0.4 : 0) + 0.6 * jaccard(s.tags || [], base.tags || []);
        const quality = wilsonLowerBound(s.stats?.totalLikes || 0, s.stats?.totalReads || 0);
        return {
            id: str(s._id),
            authorId: str(s.author._id),
            genre: s.genre || '',
            tags: s.tags || [],
            score: 0.5 * (cosine.get(str(s._id)) || 0) / maxCosine + 0.35 * content + 0.15 * Math.min(1, quality * 4),
            isTail: false,
            doc: s,
        };
    });

    return toPlain(diversify(items, { lambda: 0.7 }).slice(0, limit).map(({ doc }) => {
        const { collaborationSettings: _settings, ...rest } = doc;
        return { ...rest, author: sanitizePublicAuthor(doc.author) };
    }));
}

/**
 * "More like this" for a story page. Viewer-independent, so it is cached per
 * story and purged with it. Throws on DB failure (not cached); callers decide
 * whether that hides the section.
 */
export function getRelatedStories(storyId: string, limit = 4) {
    return unstable_cache(
        () => loadRelatedStories(storyId, limit),
        ['related-stories', storyId, String(limit)],
        { revalidate: 900, tags: [storyTag(storyId), CATALOG_TAG] }
    )();
}

// ---------------------------------------------------------------------------
// Who to follow
// ---------------------------------------------------------------------------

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
export async function suggestFollows(viewer: any | null, limit = 5, rng: Rng = Math.random): Promise<FollowSuggestion[]> {
    await connectDB();
    const viewerId = viewer ? oid(viewer._id) : null;
    const following = viewerId
        ? (await Follow.find({ follower: viewerId }).select('following').limit(MAX_FOLLOWING).lean()).map((f: any) => f.following)
        : [];
    const excluded = new Set<string>([
        ...(viewerId ? [str(viewerId)] : []),
        ...following.map(str),
        ...((viewer?.mutedAuthors || []) as unknown[]).map(str),
    ]);
    const excludedIds = [...excluded].map(oid);

    const [graph, likedStories, readStories, popular] = await Promise.all([
        following.length
            ? Follow.aggregate([
                { $match: { follower: { $in: following.slice(0, 500) }, following: { $nin: excludedIds } } },
                { $group: { _id: '$following', mutuals: { $sum: 1 }, via: { $push: '$follower' } } },
                { $sort: { mutuals: -1 } },
                { $limit: 30 },
                { $project: { mutuals: 1, via: { $slice: ['$via', 3] } } },
            ])
            : [],
        viewerId
            ? Like.find({ user: viewerId, targetType: 'story' }).sort({ createdAt: -1 }).limit(50).select('target').lean()
            : [],
        viewerId
            ? StoryInteraction.find({ user: viewerId, lastReadAt: { $ne: null } }).sort({ lastReadAt: -1 }).limit(50).select('story').lean()
            : [],
        Story.find({ status: 'published' }).sort({ 'stats.totalLikes': -1, 'stats.totalReads': -1 }).limit(30).select('author').lean(),
    ]);

    const engagedStoryIds = [...likedStories.map((l: any) => l.target), ...readStories.map((r: any) => r.story)];
    const engagedAuthors = new Map<string, number>();
    if (engagedStoryIds.length) {
        const rows = await Story.find({ _id: { $in: engagedStoryIds } }).select('author').lean();
        for (const row of rows as any[]) {
            const key = str(row.author);
            engagedAuthors.set(key, (engagedAuthors.get(key) || 0) + 1);
        }
    }

    const graphBy = new Map((graph as any[]).map((g) => [str(g._id), g]));
    const popularAuthors = new Set((popular as any[]).map((s) => str(s.author)));
    const candidateIds = [...new Set([...graphBy.keys(), ...engagedAuthors.keys(), ...popularAuthors])]
        .filter((id) => !excluded.has(id));
    if (candidateIds.length === 0) return [];

    const [users, followerRows] = await Promise.all([
        User.find({ _id: { $in: candidateIds.map(oid) }, ...getPublicUserVisibilityFilter() })
            .select('_id username displayName avatar').lean(),
        Follow.aggregate([
            { $match: { following: { $in: candidateIds.map(oid) } } },
            { $group: { _id: '$following', n: { $sum: 1 } } },
        ]),
    ]);
    const followersBy = new Map((followerRows as any[]).map((r) => [str(r._id), r.n as number]));
    const viaNames = await publicUsernames([...new Set((graph as any[]).flatMap((g) => g.via.map(str)))] as string[]);

    const scored = (users as any[]).map((user) => {
        const id = str(user._id);
        const g = graphBy.get(id);
        const mutuals = g?.mutuals || 0;
        const engaged = engagedAuthors.get(id) || 0;
        const score = 3 * mutuals + 2 * Math.min(engaged, 3) + 0.5 * Math.log1p(followersBy.get(id) || 0)
            + (popularAuthors.has(id) ? 0.5 : 0) + 0.3 * rng();
        const via = g ? (g.via as unknown[]).map((v) => viaNames.get(str(v))).find(Boolean) : null;
        const reason = mutuals > 0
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

    return scored.sort((a, b) => b.score - a.score).slice(0, limit).map((s) => s.suggestion);
}

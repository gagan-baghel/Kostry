/**
 * Ranking maths for the For You feed, "More like this" and "Who to follow".
 *
 * Pure functions only: RecommendationService gathers the signals from Mongo,
 * this file turns them into an order. Keeping I/O out is what lets the tests
 * pin the behaviour down.
 *
 * The shape follows X's open-sourced For You pipeline — candidate sources,
 * then a predicted probability per engagement action, then a weighted sum,
 * then diversity — adapted to long-form serial fiction rather than copied:
 *
 * - The heaviest positive action is writing a branch. On X a reply is worth
 *   far more than a like; on Kostry the equivalent is continuing the story.
 * - Quality is read-through, not views. Medium ranks on read ratio because a
 *   view is just a click on a title; here a reader who stays with a chapter
 *   or moves on to the next one is the signal a story is worth recommending.
 * - Engagement rates are smoothed toward Kostry's own base rate and sampled
 *   (Thompson sampling). A story with 3 reads and 1 like is uncertain, not
 *   "33% like rate": sampling gives it a fair share of exposure while its
 *   evidence builds, and the calibrated prior stops the optimistic 50%
 *   default from flooding the feed with untested stories.
 * - Popularity is log-scaled (Reddit's hot rank) so the first ten likes move
 *   a story as much as the next hundred, and one runaway hit can't own the
 *   feed.
 * - The final order is re-ranked for author and genre variety, with a
 *   floor for long-tail stories so popularity can't feed on itself.
 */

import type { FeedReason } from '@/lib/types/story';

const DAY_MS = 86_400_000;

// ---------------------------------------------------------------------------
// Weights
// ---------------------------------------------------------------------------

export type FeedAction = 'open' | 'dwell' | 'like' | 'bookmark' | 'followAuthor' | 'branch' | 'notInterested';

/**
 * Final score = Σ weight × P(action). Negative actions are rare but costly,
 * so a small probability carries a large weight, as in X's ranker.
 */
export const ACTION_WEIGHTS: Record<FeedAction, number> = {
    open: 1,
    dwell: 3,
    like: 4,
    bookmark: 6,
    followAuthor: 6,
    branch: 15,
    notInterested: -40,
};

/** A story's freshness halves every week. Serial fiction ages slower than posts. */
export const FRESHNESS_HALF_LIFE_DAYS = 7;
/** An engaged-with story's pull on the interest profile halves every month. */
export const INTEREST_HALF_LIFE_DAYS = 30;
/** Out-of-network discount: people you follow earn a little more trust. */
export const OUT_OF_NETWORK_FACTOR = 0.9;
/** New-author boost for a fresh story by someone with almost no audience yet. */
export const NEW_AUTHOR_BOOST = 1.2;
export const NEW_AUTHOR_MAX_FOLLOWERS = 10;
/** Each unengaged impression in the last week costs this much (feedback fatigue). */
export const FATIGUE_FACTOR = 0.8;

// ---------------------------------------------------------------------------
// Signals
// ---------------------------------------------------------------------------

/** Viewer-independent facts about a candidate story. */
export interface StorySignals {
    id: string;
    authorId: string;
    genre: string;
    tags: string[];
    reads: number;
    likes: number;
    bookmarks: number;
    /** Chapters written by someone other than the story's author. */
    contributions: number;
    /** Signed-in readers who opened the story, and those who kept reading. */
    readers: number;
    deepReaders: number;
    recentChapters: number;
    recentLikes: number;
    createdAt: number;
    lastActivityAt: number;
    openForContributions: boolean;
    authorFollowers: number;
    /** Distinct people with an unresolved report against the story. */
    openReports: number;
}

/** What the viewer's history says about one candidate. */
export interface ViewerSignals {
    affinity: number;
    inNetwork: boolean;
    followedLikers: number;
    followedContributors: number;
    /** Item-to-item co-engagement with what the viewer liked, 0..1. */
    coEngagement: number;
    /** Last time the viewer read, liked or saved it; null if never. */
    lastSeenAt: number | null;
    unengagedServes: number;
    isWriter: boolean;
}

export const NO_VIEWER: ViewerSignals = {
    affinity: 0,
    inNetwork: false,
    followedLikers: 0,
    followedContributors: 0,
    coEngagement: 0,
    lastSeenAt: null,
    unengagedServes: 0,
    isWriter: false,
};

export type Rng = () => number;

// ---------------------------------------------------------------------------
// Rates
// ---------------------------------------------------------------------------

/**
 * Lower bound of the Wilson score interval: "at least this share of people
 * liked it, with 95% confidence". Used where the order must be stable
 * (cached "More like this"), so small samples rank below proven ones.
 */
export function wilsonLowerBound(positive: number, total: number, z = 1.96): number {
    const n = Math.max(total, positive);
    if (n <= 0) return 0;
    const p = positive / n;
    const z2 = z * z;
    return (p + z2 / (2 * n) - z * Math.sqrt((p * (1 - p) + z2 / (4 * n)) / n)) / (1 + z2 / n);
}

function standardNormal(rng: Rng): number {
    // Box–Muller. 1 - rng() keeps log() away from 0.
    return Math.sqrt(-2 * Math.log(1 - rng())) * Math.cos(2 * Math.PI * rng());
}

/**
 * Beta-smoothed rate: `successes / trials` pulled toward `prior` by `strength`
 * pseudo-trials. With `rng`, a draw from the posterior (Thompson sampling);
 * without, its mean.
 *
 * ponytail: normal approximation of the Beta draw — accurate enough to rank
 * with; swap for a gamma-based sampler if rates are ever reported to people.
 */
export function smoothedRate(successes: number, trials: number, prior: number, strength = 20, rng?: Rng): number {
    const n = Math.max(trials, successes, 0);
    const a = Math.max(successes, 0) + prior * strength;
    const b = n - Math.max(successes, 0) + (1 - prior) * strength;
    const mean = a / (a + b);
    if (!rng) return mean;
    const sd = Math.sqrt((a * b) / ((a + b) ** 2 * (a + b + 1)));
    return clamp01(mean + sd * standardNormal(rng));
}

export interface Priors {
    like: number;
    bookmark: number;
    readThrough: number;
    branch: number;
}

/**
 * Base rates measured on the candidate pool itself, so the prior every story
 * is smoothed toward is Kostry's real rate rather than a guess.
 */
export function computePriors(stories: StorySignals[]): Priors {
    const sum = (pick: (s: StorySignals) => number) => stories.reduce((acc, s) => acc + pick(s), 0);
    const reads = Math.max(
        sum((s) => Math.max(s.reads, s.likes)),
        1,
    );
    const readers = sum((s) => s.readers);
    const ratio = (num: number, den: number, fallback: number, lo: number, hi: number) =>
        den > 0 ? Math.min(hi, Math.max(lo, num / den)) : fallback;
    return {
        like: ratio(
            sum((s) => s.likes),
            reads,
            0.08,
            0.01,
            0.5,
        ),
        bookmark: ratio(
            sum((s) => s.bookmarks),
            reads,
            0.03,
            0.005,
            0.3,
        ),
        readThrough: ratio(
            sum((s) => s.deepReaders),
            readers,
            0.35,
            0.05,
            0.9,
        ),
        branch: ratio(
            sum((s) => s.contributions),
            reads,
            0.01,
            0.001,
            0.2,
        ),
    };
}

// ---------------------------------------------------------------------------
// Prediction and scoring
// ---------------------------------------------------------------------------

function clamp01(value: number): number {
    return Math.min(1, Math.max(0, value));
}

/** Combine independent pieces of evidence: P(at least one says "yes"). */
export function noisyOr(probabilities: number[]): number {
    return 1 - probabilities.reduce((acc, p) => acc * (1 - clamp01(p)), 1);
}

/** Reddit-style volume: likes, saves and branches count for more than views. */
export function engagementPoints(s: StorySignals): number {
    return s.likes + 2 * s.bookmarks + 3 * s.contributions + 0.05 * s.reads;
}

export interface ScoreContext {
    now: number;
    priors: Priors;
    /** Largest engagementPoints in the pool, for log normalisation. */
    maxPoints: number;
    /** Present for personalised feeds (exploration); absent for stable ones. */
    rng?: Rng;
}

/**
 * P(action) for one viewer and story.
 *
 * ponytail: hand-set heuristics standing in for a learned model. Once
 * impressions → engagements are logged at volume, fit these per action
 * (logistic regression is enough) and keep the weights and re-rank as-is.
 */
export function predictActions(
    story: StorySignals,
    viewer: ViewerSignals,
    ctx: ScoreContext,
): Record<FeedAction, number> {
    const ageDays = Math.max(0, (ctx.now - story.lastActivityAt) / DAY_MS);
    const freshness = 0.5 ** (ageDays / FRESHNESS_HALF_LIFE_DAYS);
    const popularity = ctx.maxPoints > 0 ? Math.log10(1 + engagementPoints(story)) / Math.log10(1 + ctx.maxPoints) : 0;

    const relevance = noisyOr([
        0.08,
        0.55 * viewer.affinity,
        viewer.inNetwork ? 0.35 : 0,
        1 - 0.8 ** (viewer.followedLikers + 2 * viewer.followedContributors),
        0.5 * viewer.coEngagement,
        0.25 * popularity,
    ]);

    // Serial fiction lives on updates (Royal Road's Rising Stars): a story
    // gaining chapters and likes this week is worth more than its age says.
    const momentum = Math.min(
        1.8,
        1 + 0.1 * Math.min(story.recentChapters, 5) + 0.03 * Math.min(story.recentLikes, 10),
    );
    let open = relevance * (0.3 + 0.7 * freshness) * momentum;

    // Already read: only worth showing again if it has grown since.
    if (viewer.lastSeenAt !== null) {
        open *= story.lastActivityAt > viewer.lastSeenAt ? 0.85 : 0.1;
    }
    open = Math.min(0.95, open);

    const trials = Math.max(story.reads, story.likes);
    const readThrough = smoothedRate(story.deepReaders, story.readers, ctx.priors.readThrough, 10, ctx.rng);
    const likeRate = smoothedRate(story.likes, trials, ctx.priors.like, 20, ctx.rng);
    const bookmarkRate = smoothedRate(story.bookmarks, trials, ctx.priors.bookmark, 20, ctx.rng);
    const branchRate = smoothedRate(story.contributions, trials, ctx.priors.branch, 50, ctx.rng);

    const dwell = open * readThrough;
    return {
        open,
        dwell,
        like: open * likeRate,
        bookmark: open * bookmarkRate,
        followAuthor: viewer.inNetwork ? 0 : dwell * 0.05 * (0.5 + viewer.affinity),
        branch: story.openForContributions ? dwell * branchRate * (viewer.isWriter ? 2 : 0.5) : 0,
        notInterested: Math.min(
            0.5,
            (1 - relevance) * 0.01 * (1 + viewer.unengagedServes) + 0.01 * Math.min(story.openReports, 5),
        ),
    };
}

export function weightedScore(predictions: Record<FeedAction, number>): number {
    return (Object.keys(ACTION_WEIGHTS) as FeedAction[]).reduce(
        (acc, action) => acc + ACTION_WEIGHTS[action] * predictions[action],
        0,
    );
}

export function isNewAuthorStory(story: StorySignals, now: number): boolean {
    return story.authorFollowers < NEW_AUTHOR_MAX_FOLLOWERS && now - story.createdAt < 14 * DAY_MS;
}

/** Network discount, new-author boost and fatigue, applied after the weighted sum. */
export function adjustScore(score: number, story: StorySignals, viewer: ViewerSignals, now: number): number {
    if (score <= 0) return score;
    let factor = viewer.inNetwork ? 1 : OUT_OF_NETWORK_FACTOR;
    if (isNewAuthorStory(story, now)) factor *= NEW_AUTHOR_BOOST;
    factor *= FATIGUE_FACTOR ** viewer.unengagedServes;
    return score * factor;
}

export function scoreStory(story: StorySignals, viewer: ViewerSignals, ctx: ScoreContext): number {
    return adjustScore(weightedScore(predictActions(story, viewer, ctx)), story, viewer, ctx.now);
}

// ---------------------------------------------------------------------------
// Interest profile (the viewer's taste, from what they engaged with)
// ---------------------------------------------------------------------------

export interface EngagementEntry {
    genre: string;
    tags: string[];
    authorId: string;
    /** Positive for likes/saves/reads, negative for "not interested". */
    weight: number;
    at: number;
}

export interface InterestProfile {
    genres: Map<string, number>;
    tags: Map<string, number>;
    authors: Map<string, number>;
}

export const normalizeKey = (value: string) => value.trim().toLowerCase();

function bump(map: Map<string, number>, key: string, by: number) {
    if (!key) return;
    map.set(key, (map.get(key) || 0) + by);
}

/**
 * Sparse interest vector over genres, tags and authors — the part of
 * SimClusters/Phoenix retrieval a catalogue this size can use without
 * embeddings. Older engagement fades on a 30-day half-life.
 */
export function buildInterestProfile(entries: EngagementEntry[], now: number): InterestProfile {
    const profile: InterestProfile = { genres: new Map(), tags: new Map(), authors: new Map() };
    for (const entry of entries) {
        const decay = 0.5 ** (Math.max(0, now - entry.at) / (INTEREST_HALF_LIFE_DAYS * DAY_MS));
        const w = entry.weight * decay;
        bump(profile.genres, normalizeKey(entry.genre || ''), w);
        for (const tag of entry.tags || [])
            bump(profile.tags, normalizeKey(tag), (w / Math.max(1, entry.tags.length)) * 2);
        bump(profile.authors, entry.authorId, w);
    }
    return profile;
}

function maxPositive(map: Map<string, number>): number {
    let max = 0;
    for (const value of map.values()) if (value > max) max = value;
    return max;
}

/** How well a story matches the profile, 0..1. Negative feedback pulls it down. */
export function affinity(profile: InterestProfile, story: { genre: string; tags: string[]; authorId: string }): number {
    const g = maxPositive(profile.genres);
    const t = maxPositive(profile.tags);
    const a = maxPositive(profile.authors);
    const genre = g > 0 ? (profile.genres.get(normalizeKey(story.genre || '')) || 0) / g : 0;
    const tags =
        t > 0
            ? (story.tags || []).reduce((acc, tag) => acc + (profile.tags.get(normalizeKey(tag)) || 0), 0) / t / 2
            : 0;
    const author = a > 0 ? (profile.authors.get(story.authorId) || 0) / a : 0;
    return clamp01(0.5 * Math.min(1, genre) + 0.3 * Math.min(1, tags) + 0.2 * Math.min(1, author));
}

/** The viewer's strongest positive genres and tags, for candidate retrieval. */
export function topInterests(profile: InterestProfile, genres = 3, tags = 8) {
    const top = (map: Map<string, number>, n: number) =>
        [...map.entries()]
            .filter(([, v]) => v > 0)
            .sort((x, y) => y[1] - x[1])
            .slice(0, n)
            .map(([k]) => k);
    return { genres: top(profile.genres, genres), tags: top(profile.tags, tags) };
}

// ---------------------------------------------------------------------------
// Diversity re-rank
// ---------------------------------------------------------------------------

export interface RankItem {
    id: string;
    authorId: string;
    genre: string;
    tags: string[];
    score: number;
    /** Outside the popular head of the pool. */
    isTail: boolean;
}

export function jaccard(a: string[], b: string[]): number {
    if (a.length === 0 || b.length === 0) return 0;
    const setA = new Set(a.map(normalizeKey));
    const setB = new Set(b.map(normalizeKey));
    let shared = 0;
    for (const item of setA) if (setB.has(item)) shared += 1;
    return shared / (setA.size + setB.size - shared);
}

/** Genre and tag overlap, 0..1. Same-author repetition is handled separately. */
export function contentSimilarity(a: Pick<RankItem, 'genre' | 'tags'>, b: Pick<RankItem, 'genre' | 'tags'>): number {
    return (normalizeKey(a.genre || '') === normalizeKey(b.genre || '') ? 0.4 : 0) + 0.6 * jaccard(a.tags, b.tags);
}

/** Each further story by an author already on screen counts this much less (X's author diversity). */
export const AUTHOR_DECAY = 0.5;

export interface DiversifyOptions {
    /** 1 = ignore genre/tag repetition, 0 = variety above all. */
    lambda?: number;
    /** How many recent picks a candidate is compared against. */
    window?: number;
    /** Share of every prefix of the feed reserved for long-tail stories. */
    tailShare?: number;
}

/**
 * Greedy re-rank for variety, in the spirit of Maximal Marginal Relevance:
 * repeatedly take the item with the best
 *
 *   relevance × AUTHOR_DECAY^(same author among recent picks)
 *     − (1 − λ) × genre/tag similarity to recent picks
 *
 * Relevance keeps score ratios (score / best), so a small pool with wide
 * gaps behaves like a large one.
 *
 * Long-tail stories get a floor, not a nudge: whenever they fall below
 * `tailShare` of what has been picked, the next pick is the best long-tail
 * candidate. That is the lever against popularity feeding on itself
 * (Abdollahpouri et al., xQuAD re-ranking) and doubles as exploration.
 *
 * ponytail: O(n²) greedy over the candidate pool — fine for a few hundred;
 * cap the pool or bucket by author if it grows past that.
 */
export function diversify<T extends RankItem>(items: T[], options: DiversifyOptions = {}): T[] {
    const { lambda = 0.75, window = 6, tailShare = 0.25 } = options;
    if (items.length <= 1) return [...items];

    const scores = items.map((item) => item.score);
    const floor = Math.min(0, ...scores);
    const range = Math.max(...scores) - floor || 1;
    const remaining = items.map((item) => ({ item, rel: (item.score - floor) / range }));
    const picked: T[] = [];
    let tailPicked = 0;

    while (remaining.length > 0) {
        const recent = picked.slice(-window);
        const owedTail =
            tailPicked < Math.floor(tailShare * (picked.length + 1)) &&
            remaining.some(({ item }) => item.isTail && item.score > 0);
        let bestIndex = -1;
        let best = -Infinity;
        for (let i = 0; i < remaining.length; i += 1) {
            const { item, rel } = remaining[i];
            if (owedTail && !(item.isTail && item.score > 0)) continue;
            const sameAuthor = recent.filter((prev) => prev.authorId === item.authorId).length;
            const redundancy = recent.reduce((acc, prev) => Math.max(acc, contentSimilarity(item, prev)), 0);
            const marginal = rel * AUTHOR_DECAY ** sameAuthor - (1 - lambda) * redundancy;
            if (marginal > best) {
                best = marginal;
                bestIndex = i;
            }
        }
        const [{ item }] = remaining.splice(bestIndex, 1);
        if (item.isTail) tailPicked += 1;
        picked.push(item);
    }
    return picked;
}

/** Mark everything outside the top `headShare` by engagement as long tail. */
export function markLongTail<T extends { points: number }>(items: T[], headShare = 0.2): (T & { isTail: boolean })[] {
    const head = new Set(
        items
            .map((item, index) => ({ points: item.points, index }))
            .filter((entry) => entry.points > 0)
            .sort((a, b) => b.points - a.points)
            .slice(0, Math.ceil(items.length * headShare))
            .map((entry) => entry.index),
    );
    return items.map((item, index) => ({ ...item, isTail: !head.has(index) }));
}

// ---------------------------------------------------------------------------
// Explanations ("why am I seeing this?")
// ---------------------------------------------------------------------------

export interface ReasonInput {
    story: StorySignals;
    viewer: ViewerSignals;
    now: number;
    /** A public username among followed contributors / likers, if any. */
    contributorName?: string | null;
    likerName?: string | null;
    matchedGenre?: string | null;
    matchedTag?: string | null;
    fromPopularSource?: boolean;
    /** The viewer wrote it; only shown when there is too little else. */
    isOwn?: boolean;
}

function others(count: number) {
    return count > 1 ? ` and ${count - 1} other${count > 2 ? 's' : ''} you follow` : '';
}

/**
 * The single most useful explanation for a card, most personal first — the
 * Kostry version of X's social-proof context line.
 */
export function pickReason(input: ReasonInput): FeedReason | null {
    const { story, viewer, now } = input;

    if (input.isOwn) {
        return {
            kind: 'own',
            text:
                story.recentChapters > 0
                    ? `Your story · ${story.recentChapters} new chapter${story.recentChapters === 1 ? '' : 's'} this week`
                    : 'Your story',
        };
    }
    if (viewer.lastSeenAt !== null && story.lastActivityAt > viewer.lastSeenAt) {
        return { kind: 'continue', text: 'New chapters since you last read' };
    }
    if (viewer.followedContributors > 0) {
        return {
            kind: 'branched_by_follow',
            text: input.contributorName
                ? `@${input.contributorName}${others(viewer.followedContributors)} wrote a branch`
                : 'Someone you follow wrote a branch',
        };
    }
    if (viewer.followedLikers > 0) {
        return {
            kind: 'liked_by_follow',
            text: input.likerName
                ? `Liked by @${input.likerName}${others(viewer.followedLikers)}`
                : `Liked by ${viewer.followedLikers} ${viewer.followedLikers === 1 ? 'person' : 'people'} you follow`,
        };
    }
    if (viewer.coEngagement >= 0.3) {
        return { kind: 'similar_readers', text: 'Popular with readers who like what you like' };
    }
    if (viewer.affinity >= 0.25 && (input.matchedTag || input.matchedGenre)) {
        return {
            kind: 'interest',
            text: input.matchedTag ? `Because you read #${input.matchedTag}` : `Because you read ${input.matchedGenre}`,
        };
    }
    if (story.recentChapters >= 2) {
        return { kind: 'rising', text: `Rising · ${story.recentChapters} new chapters this week` };
    }
    if (isNewAuthorStory(story, now)) {
        return { kind: 'new_voice', text: story.genre ? `New voice in ${story.genre}` : 'New voice on Kostry' };
    }
    if (input.fromPopularSource && story.genre) {
        return { kind: 'trending', text: `Trending in ${story.genre}` };
    }
    return null;
}

// ---------------------------------------------------------------------------
// Cursor
// ---------------------------------------------------------------------------

/**
 * A ranked feed has no stable sort key to page on, so the cursor carries the
 * session start and page number. Later pages re-rank and drop everything
 * already served since `s`, which is what keeps them from repeating. The
 * signed-out feed is a fixed cached list and pages by offset alone (`s` = 0).
 */
export interface FeedCursor {
    s: number;
    p: number;
}

export function encodeFeedCursor(cursor: FeedCursor): string {
    return Buffer.from(JSON.stringify(cursor)).toString('base64url');
}

export function decodeFeedCursor(raw: string | null | undefined): FeedCursor | null {
    if (!raw || raw.length > 256 || !/^[A-Za-z0-9_-]+$/.test(raw)) return null;
    try {
        const parsed = JSON.parse(Buffer.from(raw, 'base64url').toString('utf8'));
        const s = parsed?.s;
        const p = parsed?.p;
        if (!Number.isSafeInteger(s) || !Number.isSafeInteger(p) || p < 0 || s < 0 || s > Date.now()) return null;
        return { s, p };
    } catch {
        return null;
    }
}

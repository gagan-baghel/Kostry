import { describe, expect, it } from 'vitest';
import {
    NO_VIEWER,
    affinity,
    buildInterestProfile,
    computePriors,
    decodeFeedCursor,
    diversify,
    encodeFeedCursor,
    markLongTail,
    pickReason,
    scoreStory,
    smoothedRate,
    wilsonLowerBound,
    type StorySignals,
    type ViewerSignals,
} from '@/lib/utils/feed-ranking';

const NOW = Date.UTC(2026, 8, 25);
const DAY = 86_400_000;

function story(overrides: Partial<StorySignals> = {}): StorySignals {
    return {
        id: 's1',
        authorId: 'a1',
        genre: 'Fantasy',
        tags: ['dragons'],
        reads: 200,
        likes: 20,
        bookmarks: 5,
        contributions: 2,
        readers: 40,
        deepReaders: 15,
        recentChapters: 0,
        recentLikes: 0,
        createdAt: NOW - 30 * DAY,
        lastActivityAt: NOW - 2 * DAY,
        openForContributions: true,
        authorFollowers: 50,
        openReports: 0,
        ...overrides,
    };
}

const viewer = (overrides: Partial<ViewerSignals> = {}): ViewerSignals => ({ ...NO_VIEWER, ...overrides });

function ctxFor(stories: StorySignals[]) {
    return { now: NOW, priors: computePriors(stories), maxPoints: 100 };
}

// Deterministic RNG so Thompson sampling is testable.
function seeded(seed: number) {
    let x = seed;
    return () => {
        x = (x * 1664525 + 1013904223) % 2 ** 32;
        return x / 2 ** 32;
    };
}

describe('rates', () => {
    it('ranks proven quality above a lucky small sample (Wilson)', () => {
        expect(wilsonLowerBound(2, 2)).toBeLessThan(wilsonLowerBound(95, 100));
        expect(wilsonLowerBound(0, 0)).toBe(0);
    });

    it('smooths a tiny sample toward the prior instead of trusting it', () => {
        // 1 like from 1 read is not a 100% like rate.
        expect(smoothedRate(1, 1, 0.05)).toBeLessThan(0.1);
        // Lots of evidence overrides the prior.
        expect(smoothedRate(400, 1000, 0.05)).toBeGreaterThan(0.35);
    });

    it('explores uncertain stories more than proven ones (Thompson sampling)', () => {
        const spread = (successes: number, trials: number) => {
            const rng = seeded(7);
            const draws = Array.from({ length: 400 }, () => smoothedRate(successes, trials, 0.1, 20, rng));
            return Math.max(...draws) - Math.min(...draws);
        };
        expect(spread(1, 3)).toBeGreaterThan(spread(300, 3000));
    });
});

describe('scoring', () => {
    const base = story();
    const ctx = ctxFor([base]);

    it('scores a story liked by people you follow above the same story cold', () => {
        expect(scoreStory(base, viewer({ followedLikers: 2 }), ctx)).toBeGreaterThan(scoreStory(base, viewer(), ctx));
    });

    it('rewards matching the reader’s taste', () => {
        expect(scoreStory(base, viewer({ affinity: 0.9 }), ctx)).toBeGreaterThan(
            scoreStory(base, viewer({ affinity: 0 }), ctx),
        );
    });

    it('demotes an already-read story unless it has new chapters', () => {
        const caughtUp = viewer({ affinity: 0.5, lastSeenAt: NOW - DAY });
        const behind = viewer({ affinity: 0.5, lastSeenAt: NOW - 5 * DAY });
        const fresh = viewer({ affinity: 0.5 });
        expect(scoreStory(base, caughtUp, ctx)).toBeLessThan(scoreStory(base, behind, ctx));
        expect(scoreStory(base, behind, ctx)).toBeLessThanOrEqual(scoreStory(base, fresh, ctx));
    });

    it('fades stories the feed keeps showing without engagement', () => {
        expect(scoreStory(base, viewer({ unengagedServes: 3 }), ctx)).toBeLessThan(scoreStory(base, viewer(), ctx));
    });

    it('prefers a story readers stay with over one they bounce off', () => {
        const sticky = story({ readers: 100, deepReaders: 80 });
        const bouncy = story({ readers: 100, deepReaders: 5 });
        const pool = ctxFor([sticky, bouncy]);
        expect(scoreStory(sticky, viewer(), pool)).toBeGreaterThan(scoreStory(bouncy, viewer(), pool));
    });

    it('gives a fresh story from a new writer a boost over an identical established one', () => {
        const newcomer = story({ authorFollowers: 1, createdAt: NOW - 3 * DAY });
        const established = story({ authorFollowers: 500, createdAt: NOW - 3 * DAY });
        const pool = ctxFor([newcomer, established]);
        expect(scoreStory(newcomer, viewer(), pool)).toBeGreaterThan(scoreStory(established, viewer(), pool));
    });
});

describe('interest profile', () => {
    it('matches genres and tags the reader engaged with, and not ones they dismissed', () => {
        const profile = buildInterestProfile(
            [
                { genre: 'Fantasy', tags: ['dragons'], authorId: 'a1', weight: 4, at: NOW },
                { genre: 'Horror', tags: ['gore'], authorId: 'a2', weight: -4, at: NOW },
            ],
            NOW,
        );
        const fantasy = affinity(profile, { genre: 'fantasy', tags: ['Dragons'], authorId: 'a9' });
        const horror = affinity(profile, { genre: 'Horror', tags: ['gore'], authorId: 'a2' });
        expect(fantasy).toBeGreaterThan(0.5);
        expect(horror).toBe(0);
    });

    it('lets old engagement fade', () => {
        const recent = buildInterestProfile([{ genre: 'Fantasy', tags: [], authorId: 'a', weight: 3, at: NOW }], NOW);
        const old = buildInterestProfile(
            [{ genre: 'Fantasy', tags: [], authorId: 'a', weight: 3, at: NOW - 120 * DAY }],
            NOW,
        );
        expect(old.genres.get('fantasy')!).toBeLessThan(recent.genres.get('fantasy')! / 10);
    });
});

describe('diversify', () => {
    const item = (id: string, authorId: string, score: number, genre = 'Fantasy') => ({
        id,
        authorId,
        genre,
        tags: [],
        score,
        isTail: false,
    });

    it('does not stack one author when others are available', () => {
        const ranked = diversify([
            item('a1', 'ana', 1.0),
            item('a2', 'ana', 0.99),
            item('a3', 'ana', 0.98),
            item('b1', 'ben', 0.7, 'Sci-Fi'),
            item('c1', 'cy', 0.6, 'Mystery'),
        ]);
        for (let i = 1; i < 3; i += 1) {
            expect(ranked[i].authorId === ranked[i - 1].authorId).toBe(false);
        }
        expect(ranked).toHaveLength(5);
    });

    it('keeps the best item first', () => {
        expect(diversify([item('x', 'a', 0.2), item('y', 'b', 0.9)])[0].id).toBe('y');
    });

    it('reserves room for long-tail stories', () => {
        const head = Array.from({ length: 8 }, (_, i) => ({ ...item(`h${i}`, `h${i}`, 1 - i * 0.01, `g${i}`) }));
        const tail = [{ ...item('t1', 't1', 0.3, 'z'), isTail: true }];
        const ranked = diversify([...head, ...tail]);
        expect(ranked.findIndex((r) => r.id === 't1')).toBeLessThan(5);
    });

    it('marks everything outside the popular head as long tail', () => {
        const marked = markLongTail([{ points: 100 }, { points: 50 }, { points: 1 }, { points: 0 }, { points: 0 }]);
        expect(marked.map((m) => m.isTail)).toEqual([false, true, true, true, true]);
    });
});

describe('reasons', () => {
    it('explains the most personal signal first', () => {
        const s = story({ recentChapters: 3 });
        expect(pickReason({ story: s, viewer: viewer({ followedLikers: 3 }), now: NOW, likerName: 'ana' })?.text).toBe(
            'Liked by @ana and 2 others you follow',
        );
        expect(pickReason({ story: s, viewer: viewer({ lastSeenAt: NOW - 5 * DAY }), now: NOW })?.kind).toBe(
            'continue',
        );
        expect(pickReason({ story: s, viewer: viewer(), now: NOW })?.kind).toBe('rising');
    });

    it('labels the reader’s own story instead of recommending it as someone else’s', () => {
        expect(
            pickReason({
                story: story({ recentChapters: 2 }),
                viewer: viewer({ followedLikers: 3 }),
                now: NOW,
                isOwn: true,
            }),
        ).toEqual({ kind: 'own', text: 'Your story · 2 new chapters this week' });
        expect(pickReason({ story: story(), viewer: viewer(), now: NOW, isOwn: true })?.text).toBe('Your story');
    });

    it('never names a hidden account', () => {
        expect(
            pickReason({ story: story(), viewer: viewer({ followedContributors: 1 }), now: NOW, contributorName: null })
                ?.text,
        ).toBe('Someone you follow wrote a branch');
    });
});

describe('cursor', () => {
    it('round-trips and rejects garbage', () => {
        expect(decodeFeedCursor(encodeFeedCursor({ s: NOW, p: 2 }))).toEqual({ s: NOW, p: 2 });
        expect(decodeFeedCursor(encodeFeedCursor({ s: 0, p: 1 }))).toEqual({ s: 0, p: 1 });
        expect(decodeFeedCursor('not-a-cursor')).toBeNull();
        expect(decodeFeedCursor(encodeFeedCursor({ s: NOW, p: -1 }))).toBeNull();
    });
});

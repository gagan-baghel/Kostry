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
//
// Each stage lives in lib/services/recommendation/; this module is the public entry point.

export { getForYouPage, getPublicForYouPage, type FeedPage, type FeedStory } from './recommendation/for-you';
export { getRelatedStories } from './recommendation/related';
export { suggestFollows, type FollowSuggestion } from './recommendation/follow-suggestions';
export { recordReadSignal, setNotInterested, type ReadSignal } from './recommendation/signals';
export { MAX_FEED_PAGES, type FeedViewer } from './recommendation/shared';

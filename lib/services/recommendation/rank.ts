// Stages 5–6 — scoring, diversity re-rank, and shaping a ranked story for the client.

import User from '@/lib/models/User';
import { getPublicUserVisibilityFilter, sanitizePublicAuthor } from '@/lib/utils/anonymization';
import {
    computePriors,
    diversify,
    engagementPoints,
    markLongTail,
    normalizeKey,
    pickReason,
    scoreStory,
    type RankItem,
    type Rng,
    type ViewerSignals,
} from '@/lib/utils/feed-ranking';
import { oid, str, type Source } from './shared';
import type { Candidate } from './hydrate';
import type { ViewerContext } from './viewer-context';

export interface Ranked extends RankItem {
    candidate: Candidate;
    viewer: ViewerSignals;
}

export function rank(
    candidates: Candidate[],
    viewerFor: (c: Candidate) => ViewerSignals,
    now: number,
    rng?: Rng,
): Ranked[] {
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
export async function publicUsernames(ids: string[]): Promise<Map<string, string>> {
    if (ids.length === 0) return new Map();
    const users = await User.find({ _id: { $in: ids.map(oid) }, ...getPublicUserVisibilityFilter() })
        .select('username')
        .lean();
    return new Map(users.map((u) => [str(u._id), u.username]));
}

export function present(
    item: Ranked,
    sources: Set<Source> | undefined,
    names: Map<string, string>,
    ctx: ViewerContext | null,
    now: number,
) {
    const { candidate, viewer } = item;
    const firstNamed = (ids: string[]) => ids.map((id) => names.get(id)).find(Boolean) || null;
    const matchedTag = ctx
        ? candidate.signals.tags.find((tag) => (ctx.profile.tags.get(normalizeKey(tag)) || 0) > 0) || null
        : null;
    const matchedGenre =
        ctx && (ctx.profile.genres.get(normalizeKey(candidate.signals.genre)) || 0) > 0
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

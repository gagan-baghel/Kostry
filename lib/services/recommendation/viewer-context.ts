// Stage 1 — query hydration: who the viewer follows and what they engaged with or dismissed.

import { Types } from 'mongoose';
import Story from '@/lib/models/Story';
import Chapter from '@/lib/models/Chapter';
import Like from '@/lib/models/Like';
import Bookmark from '@/lib/models/Bookmark';
import Comment from '@/lib/models/Comment';
import Follow from '@/lib/models/Follow';
import Report from '@/lib/models/Report';
import StoryInteraction from '@/lib/models/StoryInteraction';
import {
    buildInterestProfile,
    normalizeKey,
    topInterests,
    type EngagementEntry,
    type InterestProfile,
} from '@/lib/utils/feed-ranking';
import { MAX_FOLLOWING, oid, str, type FeedViewer } from './shared';

export interface ViewerContext {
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

export async function loadViewerContext(viewer: FeedViewer, now: number): Promise<ViewerContext> {
    const id = oid(viewer._id);
    const [follows, storyLikes, chapterLikes, bookmarks, reads, dismissed, reports, comments, written] =
        await Promise.all([
            Follow.find({ follower: id }).select('following').limit(MAX_FOLLOWING).lean(),
            Like.find({ user: id, targetType: 'story' })
                .sort({ createdAt: -1 })
                .limit(100)
                .select('target createdAt')
                .lean(),
            Like.find({ user: id, targetType: 'chapter' })
                .sort({ createdAt: -1 })
                .limit(100)
                .select('target createdAt')
                .lean(),
            Bookmark.find({ user: id, targetType: 'story' })
                .sort({ createdAt: -1 })
                .limit(100)
                .select('target createdAt')
                .lean(),
            StoryInteraction.find({ user: id, lastReadAt: { $ne: null } })
                .sort({ lastReadAt: -1 })
                .limit(100)
                .select('story lastReadAt chapterReads dwells')
                .lean(),
            StoryInteraction.find({ user: id, notInterestedAt: { $type: 'date' } })
                .sort({ notInterestedAt: -1 })
                .limit(500)
                .select('story notInterestedAt')
                .lean(),
            Report.find({ reporterUserId: id, subjectType: 'story' })
                .sort({ createdAt: -1 })
                .limit(500)
                .select('subjectId')
                .lean(),
            Comment.find({ author: id, targetType: { $in: ['story', 'chapter'] } })
                .sort({ createdAt: -1 })
                .limit(50)
                .select('targetType targetId createdAt')
                .lean(),
            Chapter.find({ author: id }).sort({ createdAt: -1 }).limit(50).select('story createdAt').lean(),
        ]);

    // Chapter-level signals count toward the story they belong to.
    const chapterIds = [
        ...chapterLikes.map((l) => l.target),
        ...comments.filter((c) => c.targetType === 'chapter').map((c) => c.targetId),
    ];
    const chapterStory = new Map<string, string>();
    if (chapterIds.length > 0) {
        const rows = await Chapter.find({ _id: { $in: chapterIds } })
            .select('story')
            .lean();
        for (const row of rows) chapterStory.set(str(row._id), str(row.story));
    }

    const signals: { story: string; weight: number; at: number }[] = [];
    const at = (value: unknown) => new Date(value as string).getTime() || now;
    for (const l of storyLikes) signals.push({ story: str(l.target), weight: 3, at: at(l.createdAt) });
    for (const l of chapterLikes) {
        const story = chapterStory.get(str(l.target));
        if (story) signals.push({ story, weight: 2, at: at(l.createdAt) });
    }
    for (const b of bookmarks) signals.push({ story: str(b.target), weight: 4, at: at(b.createdAt) });
    for (const r of reads) {
        const depth = 1 + Math.min(2, Math.log2(1 + (r.chapterReads || 0))) + ((r.dwells || 0) > 0 ? 1 : 0);
        signals.push({ story: str(r.story), weight: depth, at: at(r.lastReadAt) });
    }
    for (const c of comments) {
        const story = c.targetType === 'story' ? str(c.targetId) : chapterStory.get(str(c.targetId));
        if (story) signals.push({ story, weight: 3, at: at(c.createdAt) });
    }
    for (const w of written) signals.push({ story: str(w.story), weight: 5, at: at(w.createdAt) });

    const seenAt = new Map<string, number>();
    for (const s of signals) seenAt.set(s.story, Math.max(seenAt.get(s.story) || 0, s.at));

    const notInterested = new Set(dismissed.map((d) => str(d.story)));
    const negative = dismissed.map((d) => ({ story: str(d.story), weight: -4, at: at(d.notInterestedAt) }));

    // Genre, tags and author of everything engaged with, to build the profile.
    const engagedIds = [...new Set([...signals, ...negative].map((s) => s.story))];
    const engagedStories =
        engagedIds.length > 0
            ? await Story.find({ _id: { $in: engagedIds.map(oid) } })
                  .select('genre tags author')
                  .lean()
            : [];
    const meta = new Map(engagedStories.map((s) => [str(s._id), s]));
    const entries: EngagementEntry[] = [];
    for (const s of [...signals, ...negative]) {
        const story = meta.get(s.story);
        if (!story) continue;
        entries.push({
            genre: story.genre || '',
            tags: story.tags || [],
            authorId: str(story.author),
            weight: s.weight,
            at: s.at,
        });
    }
    const profile = buildInterestProfile(entries, now);
    const top = topInterests(profile);
    const topGenres = new Set<string>();
    const topTags = new Set<string>();
    for (const entry of entries) {
        if (top.genres.includes(normalizeKey(entry.genre))) topGenres.add(entry.genre);
        for (const tag of entry.tags) if (top.tags.includes(normalizeKey(tag))) topTags.add(tag);
    }

    const following = follows.map((f) => f.following);
    return {
        id,
        idStr: str(id),
        following,
        followingSet: new Set(following.map(str)),
        muted: new Set((viewer.mutedAuthors || []).map(str)),
        notInterested,
        reported: new Set(reports.map((r) => str(r.subjectId))),
        seenAt,
        seeds: [...new Set([...storyLikes, ...bookmarks].map((x) => str(x.target)))].slice(0, 50).map(oid),
        profile,
        topGenres: [...topGenres],
        topTags: [...topTags],
        isWriter: written.length > 0,
    };
}

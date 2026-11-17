// Bookmarks: save/remove (idempotent desired-state), list the viewer's saved items, and check one.
// Routes handle HTTP (rate limit, auth, params); this module owns the queries.

import type { Types } from 'mongoose';
import Bookmark from '@/lib/models/Bookmark';
import Like from '@/lib/models/Like';
import Story from '@/lib/models/Story';
import Chapter from '@/lib/models/Chapter';
import type { AuthUser } from '@/lib/middleware/auth';
import { requireVisibleTarget, type EngagementTarget } from '@/lib/services/EngagementService';
import { toChapterCard } from '@/lib/services/ChapterService';
import { encodeDateCursor, parseDateCursor } from '@/lib/api/cursor';
import { HttpError } from '@/lib/api/transaction';
import { PUBLIC_AUTHOR_SELECT, sanitizePublicAuthor } from '@/lib/utils/anonymization';
import { sameId } from '@/lib/utils/ids';

/**
 * Sets the bookmark to `desired`, so a retried or double-sent request lands in
 * the same place. Without it this toggles, for older clients: delete first,
 * and create only if there was nothing to delete. Returns the new state.
 */
export async function setBookmark(user: AuthUser, target: EngagementTarget, desired?: boolean): Promise<boolean> {
    await requireVisibleTarget(target, user._id.toString());
    const filter = { user: user._id, targetType: target.targetType, target: target.targetId };

    if (desired !== true) {
        const removed = await Bookmark.findOneAndDelete(filter);
        if (removed || desired === false) return false;
    }
    try {
        await Bookmark.create(filter);
    } catch (error) {
        // A racing request created it first; the outcome is the same.
        if ((error as { code?: number }).code !== 11000) throw error;
    }
    return true;
}

/** Removes a bookmark; 404 when there was none. */
export async function removeBookmark(user: AuthUser, target: EngagementTarget) {
    await requireVisibleTarget(target, user._id.toString());
    const removed = await Bookmark.findOneAndDelete({
        user: user._id,
        targetType: target.targetType,
        target: target.targetId,
    });
    if (!removed) throw new HttpError(404, 'Bookmark not found');
}

/**
 * The viewer's bookmarks, newest first, each with its target shaped as a card.
 * Targets the viewer can no longer see (unpublished, archived, deleted) are dropped.
 */
export async function listBookmarks(
    user: AuthUser,
    params: { type: 'story' | 'chapter' | null; limit: number; cursor: string | null },
) {
    const query: Record<string, unknown> = { user: user._id };
    if (params.type) query.targetType = params.type;
    const cursor = parseDateCursor(params.cursor);
    if (cursor) {
        const cursorDate = new Date(cursor.createdAt);
        query.$or = [{ createdAt: { $lt: cursorDate } }, { createdAt: cursorDate, _id: { $lt: cursor._id } }];
    }

    // Targets are fetched separately: `target` uses refPath, which populate trips on.
    const raw = await Bookmark.find(query).sort({ createdAt: -1, _id: -1 }).limit(params.limit).lean();
    const idsOf = (type: 'story' | 'chapter') => raw.filter((b) => b.targetType === type).map((b) => b.target);
    const storyIds = idsOf('story');
    const chapterIds = idsOf('chapter');

    const [stories, chapters, likes] = await Promise.all([
        Story.find({ _id: { $in: storyIds } })
            .select('title slug description genre tags stats createdAt author status')
            .populate('author', PUBLIC_AUTHOR_SELECT)
            .lean(),
        Chapter.find({ _id: { $in: chapterIds } })
            .select('title slug chapterNumber author story stats createdAt isArchived anonymization')
            .populate('author', PUBLIC_AUTHOR_SELECT)
            .populate<{
                story: {
                    _id: Types.ObjectId;
                    title: string;
                    slug: string;
                    author: Types.ObjectId;
                    status: string;
                } | null;
            }>('story', 'title slug author status')
            .lean(),
        Like.find({
            user: user._id,
            $or: [
                { targetType: 'story', target: { $in: storyIds } },
                { targetType: 'chapter', target: { $in: chapterIds } },
            ],
        })
            .select('target targetType')
            .lean(),
    ]);

    const storyMap = new Map(stories.map((s) => [s._id.toString(), s]));
    const chapterMap = new Map(chapters.map((c) => [c._id.toString(), c]));
    const liked = new Set(likes.map((like) => `${like.targetType}:${like.target}`));

    const cardFor = (type: string, id: string) => {
        const flags = { isLiked: liked.has(`${type}:${id}`), isBookmarked: true };
        if (type === 'story') {
            const s = storyMap.get(id);
            if (!s?.slug || (s.status !== 'published' && !sameId(s.author, user._id))) return null;
            return {
                ...s,
                author: sanitizePublicAuthor(s.author),
                stats: {
                    totalLikes: s.stats?.totalLikes ?? 0,
                    totalReads: s.stats?.totalReads ?? 0,
                    totalBranches: s.stats?.totalBranches ?? 0,
                    totalChapters: s.stats?.totalChapters ?? 0,
                },
                type: 'story' as const,
                ...flags,
            };
        }
        const c = chapterMap.get(id);
        if (!c || c.isArchived || !c.slug || !c.story?.slug) return null;
        const canView =
            c.story.status === 'published' || sameId(c.story.author, user._id) || sameId(c.author, user._id);
        return canView ? { ...toChapterCard(c), ...flags } : null;
    };

    const bookmarks = raw.flatMap((b) => {
        const target = cardFor(b.targetType, b.target.toString());
        return target ? [{ ...b, _id: b._id.toString(), target, targetType: b.targetType, isBroken: false }] : [];
    });

    const last = raw[raw.length - 1];
    return { bookmarks, pagination: { nextCursor: last ? encodeDateCursor(last) : null } };
}

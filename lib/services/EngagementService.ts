import Story from '@/lib/models/Story';
import Chapter from '@/lib/models/Chapter';
import Like from '@/lib/models/Like';
import Bookmark from '@/lib/models/Bookmark';
import Comment from '@/lib/models/Comment';
import { isValidObjectId, type ClientSession } from 'mongoose';
import { hasArchivedAncestor } from '@/lib/utils/archive';
import { HttpError, runInTransaction } from '@/lib/api/transaction';
import type { AuthUser } from '@/lib/middleware/auth';
import { notifyOncePerDay } from '@/lib/api/notify';

type TargetType = 'story' | 'chapter';

type StatField = 'stats.totalLikes' | 'stats.totalReads' | 'stats.likes' | 'stats.reads' | 'stats.comments';

async function safeDecrement(
    model: typeof Story | typeof Chapter,
    id: string,
    field: StatField,
    amount: number,
    session?: ClientSession,
) {
    if (amount >= 0) return;
    await (model as typeof Story).findOneAndUpdate(
        { _id: id },
        [
            {
                $set: {
                    [field]: {
                        $max: [
                            0,
                            {
                                $add: [{ $ifNull: [`$${field}`, 0] }, amount],
                            },
                        ],
                    },
                },
            },
        ],
        // Mongoose 9 no longer auto-detects aggregation-pipeline updates; without
        // this flag it throws "Cannot pass an array to query updates". This path
        // powers every stat decrement (unlike, un-bookmark, un-read, etc.).
        { updatePipeline: true, session },
    );
}

export class EngagementService {
    static async ensureStoryExists(storyId: string, viewerId?: string | null, session?: ClientSession) {
        const story = await Story.findById(storyId)
            .select('_id author status stats.totalReads')
            .session(session ?? null)
            .lean();
        if (!story) return null;
        if (story.status !== 'published') {
            const viewer = viewerId ? viewerId.toString() : null;
            if (!viewer || story.author?.toString() !== viewer) {
                return null;
            }
        }
        return story;
    }

    static async ensureChapterExists(chapterId: string, viewerId?: string | null, session?: ClientSession) {
        const chapter = await Chapter.findById(chapterId)
            .select('_id story author isArchived branchType stats.reads')
            .session(session ?? null)
            .lean();
        // Pending submissions are unpublished drafts under review: nobody can
        // like, bookmark or comment on them.
        if (!chapter || chapter.isArchived || chapter.branchType === 'pending') return null;
        if (await hasArchivedAncestor(chapter._id, session)) return null;
        const story = await Story.findById(chapter.story)
            .select('_id author status')
            .session(session ?? null)
            .lean();
        if (!story) return null;
        if (story.status !== 'published') {
            const viewer = viewerId ? viewerId.toString() : null;
            const canView = !!viewer && (story.author?.toString() === viewer || chapter.author?.toString() === viewer);
            if (!canView) {
                return null;
            }
        }
        return chapter;
    }

    static async ensureCommentThreadVisible(commentId: string, viewerId?: string | null, session?: ClientSession) {
        const visited = new Set<string>();
        let currentId = commentId;
        while (currentId && visited.size < 100) {
            if (visited.has(currentId)) return false;
            visited.add(currentId);
            const comment = await Comment.findById(currentId)
                .select('targetType targetId')
                .session(session ?? null)
                .lean();
            if (!comment) return false;
            if (comment.targetType === 'story') {
                return !!(await this.ensureStoryExists(String(comment.targetId), viewerId, session));
            }
            if (comment.targetType === 'chapter') {
                return !!(await this.ensureChapterExists(String(comment.targetId), viewerId, session));
            }
            if (comment.targetType !== 'comment') return false;
            currentId = String(comment.targetId);
        }
        return false;
    }

    static async setLike(userId: string, targetType: TargetType, targetId: string, desired?: boolean) {
        return runInTransaction(async (session) => {
            const target =
                targetType === 'story'
                    ? await this.ensureStoryExists(targetId, userId, session)
                    : await this.ensureChapterExists(targetId, userId, session);
            if (!target) throw new HttpError(404, 'Content not found');
            const filter = { user: userId, targetType, target: targetId };
            const existing = await Like.findOne(filter).session(session);
            const liked = desired ?? !existing;
            if (liked === !!existing) return liked;

            if (liked) {
                await Like.create([filter], { session });
            } else {
                await Like.deleteOne({ _id: existing!._id }).session(session);
            }
            const field = targetType === 'story' ? 'stats.totalLikes' : 'stats.likes';
            const update = [
                { $set: { [field]: { $max: [0, { $add: [{ $ifNull: [`$${field}`, 0] }, liked ? 1 : -1] }] } } },
            ];
            const options = { session, updatePipeline: true };
            if (targetType === 'story') {
                await Story.updateOne({ _id: targetId }, update, options);
            } else {
                await Chapter.updateOne({ _id: targetId }, update, options);
            }
            return liked;
        });
    }

    static async incrementStoryReads(storyId: string, delta: number) {
        if (delta < 0) {
            await safeDecrement(Story, storyId, 'stats.totalReads', delta);
            return;
        }
        await Story.findByIdAndUpdate(storyId, { $inc: { 'stats.totalReads': delta } });
    }

    static async incrementChapterReads(chapterId: string, delta: number) {
        if (delta < 0) {
            await safeDecrement(Chapter, chapterId, 'stats.reads', delta);
            return;
        }
        await Chapter.findByIdAndUpdate(chapterId, { $inc: { 'stats.reads': delta } });
    }

    static async incrementChapterComments(chapterId: string, delta: number, session?: ClientSession) {
        if (delta < 0) {
            await safeDecrement(Chapter, chapterId, 'stats.comments', delta, session);
            return;
        }
        await Chapter.findByIdAndUpdate(chapterId, { $inc: { 'stats.comments': delta } }, { session });
    }

    static async getEngagementFlags(userId: string, targetType: TargetType, targetIds: string[]) {
        if (targetIds.length === 0) {
            return { liked: new Set<string>(), bookmarked: new Set<string>() };
        }

        const filter = { user: userId, targetType, target: { $in: targetIds } };
        const [userLikes, userBookmarks] = await Promise.all([
            Like.find(filter).select('target').lean(),
            Bookmark.find(filter).select('target').lean(),
        ]);

        return {
            liked: new Set(userLikes.map((like) => like.target.toString())),
            bookmarked: new Set(userBookmarks.map((bookmark) => bookmark.target.toString())),
        };
    }

    /**
     * Adds `isLiked` / `isBookmarked` to every item in one query per collection,
     * so cards never call /api/likes/check one by one. Anonymous viewers get
     * explicit `false`s, which stops the client from fetching them itself.
     */
    static async withFlags<T extends { _id: { toString(): string } }>(
        viewerId: string | null | undefined,
        targetType: TargetType,
        items: T[],
    ): Promise<(T & { isLiked: boolean; isBookmarked: boolean })[]> {
        const flags =
            viewerId && items.length > 0
                ? await EngagementService.getEngagementFlags(
                      viewerId,
                      targetType,
                      items.map((item) => item._id.toString()),
                  )
                : null;
        return items.map((item) => ({
            ...item,
            isLiked: flags?.liked.has(item._id.toString()) ?? false,
            isBookmarked: flags?.bookmarked.has(item._id.toString()) ?? false,
        }));
    }
}

export type EngagementTarget = { targetType: 'story' | 'chapter'; targetId: string };

/** Reads `chapterId` / `storyId` (chapter wins when both are given). 400 when neither is. */
export function parseTarget(chapterId: unknown, storyId: unknown): EngagementTarget {
    const targetId = chapterId || storyId;
    if (!targetId || typeof targetId !== 'string') throw new HttpError(400, 'Chapter ID or Story ID is required');
    return { targetType: chapterId ? 'chapter' : 'story', targetId };
}

/** 404 unless the viewer may see (and so engage with) the target. */
export async function requireVisibleTarget({ targetType, targetId }: EngagementTarget, viewerId: string) {
    const found =
        targetType === 'chapter'
            ? await EngagementService.ensureChapterExists(targetId, viewerId)
            : await EngagementService.ensureStoryExists(targetId, viewerId);
    if (!found) throw new HttpError(404, targetType === 'chapter' ? 'Chapter not found' : 'Story not found');
}

/**
 * Whether the viewer has liked or bookmarked one story (id or slug) or chapter.
 * Answers `false` rather than erroring for anything the viewer cannot see.
 */
export async function hasEngaged(
    kind: 'like' | 'bookmark',
    viewer: AuthUser,
    target: EngagementTarget,
): Promise<boolean> {
    let resolvedId: string | null = target.targetId;
    if (!isValidObjectId(resolvedId)) {
        if (target.targetType === 'chapter') return false;
        const story = await Story.findOne({ slug: resolvedId }).select('_id').lean();
        resolvedId = story ? story._id.toString() : null;
        if (!resolvedId) return false;
    }

    const viewerId = viewer._id.toString();
    const visible =
        target.targetType === 'chapter'
            ? await EngagementService.ensureChapterExists(resolvedId, viewerId)
            : await EngagementService.ensureStoryExists(resolvedId, viewerId);
    if (!visible) return false;

    const Model = kind === 'like' ? Like : Bookmark;
    return !!(await (Model as typeof Like).exists({
        user: viewer._id,
        targetType: target.targetType,
        target: resolvedId,
    }));
}

/** Tells the author someone liked their work. Never for your own, and once a day per liker. */
export async function notifyLike(user: AuthUser, target: EngagementTarget) {
    const isChapter = target.targetType === 'chapter';
    const liked = isChapter
        ? await Chapter.findById(target.targetId).select('author title story').lean()
        : await Story.findById(target.targetId).select('author title').lean();
    if (!liked || String(liked.author) === String(user._id)) return;
    await notifyOncePerDay(
        {
            user: liked.author,
            type: isChapter ? 'chapter_liked' : 'story_liked',
            title: user.displayName || user.username || 'Someone',
            message: `liked your ${target.targetType} "${liked.title}".`,
            metadata: {
                storyId: 'story' in liked ? liked.story : liked._id,
                ...(isChapter ? { chapterId: liked._id } : {}),
                fromUserId: user._id,
            },
        },
        'like',
    );
}

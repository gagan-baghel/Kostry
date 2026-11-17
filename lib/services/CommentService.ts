// Comments: list a thread, post, delete with replies, and vote.
// Routes handle HTTP (rate limit, auth, params); this module owns the queries.

import { Types } from 'mongoose';
import Comment from '@/lib/models/Comment';
import CommentVote from '@/lib/models/CommentVote';
import type { AuthUser } from '@/lib/middleware/auth';
import { EngagementService } from '@/lib/services/EngagementService';
import { encodeDateCursor, parseDateCursor } from '@/lib/api/cursor';
import { HttpError, runInTransaction } from '@/lib/api/transaction';
import { notifyBestEffort } from '@/lib/api/notify';
import { isValidObjectId } from '@/lib/api/validation';
import { PUBLIC_AUTHOR_SELECT, sanitizePublicAuthor } from '@/lib/utils/anonymization';
import { sameId } from '@/lib/utils/ids';

export type CommentTargetType = 'story' | 'chapter' | 'comment';
export type CommentTarget = { targetType: CommentTargetType; targetId: string; parentComment: string | null };

const TARGET_TYPES: readonly string[] = ['story', 'chapter', 'comment'];
const SNIPPET_MAX = 120;

/** Validates the target fields shared by listing and posting. */
export function parseCommentTarget(targetType: unknown, targetId: unknown, parentComment: unknown): CommentTarget {
    if (!targetType || !targetId) throw new HttpError(400, 'targetType and targetId are required');
    if (typeof targetType !== 'string' || !TARGET_TYPES.includes(targetType))
        throw new HttpError(400, 'targetType is invalid');
    if (!isValidObjectId(targetId)) throw new HttpError(400, 'targetId is invalid');
    if (parentComment && !isValidObjectId(parentComment)) throw new HttpError(400, 'parentComment is invalid');
    return {
        targetType: targetType as CommentTargetType,
        targetId: String(targetId),
        parentComment: parentComment ? String(parentComment) : null,
    };
}

/**
 * 404 unless the viewer may see the target. Returns who should hear about a
 * new comment on it and where the notification should link.
 */
async function requireVisibleTarget({ targetType, targetId }: CommentTarget, viewerId?: string) {
    if (targetType === 'story') {
        const story = await EngagementService.ensureStoryExists(targetId, viewerId);
        if (!story) throw new HttpError(404, 'Story not found');
        return { recipient: story.author as unknown, meta: { storyId: story._id } };
    }
    if (targetType === 'chapter') {
        const chapter = await EngagementService.ensureChapterExists(targetId, viewerId);
        if (!chapter) throw new HttpError(404, 'Chapter not found');
        return { recipient: chapter.author as unknown, meta: { storyId: chapter.story, chapterId: chapter._id } };
    }
    if (!(await EngagementService.ensureCommentThreadVisible(targetId, viewerId)))
        throw new HttpError(404, 'Comment not found');
    return { recipient: null as unknown, meta: {} };
}

/** A page of comments on a target (or direct replies to `parentComment`), newest first, with the viewer's votes. */
export async function listComments(
    target: CommentTarget,
    params: { limit: number; cursor: string | null },
    viewer: AuthUser | null,
) {
    await requireVisibleTarget(target, viewer?._id.toString());

    // Without parentComment this is every comment on the target, for building the tree.
    const query: Record<string, unknown> = { targetType: target.targetType, targetId: target.targetId };
    if (target.parentComment) query.parentComment = target.parentComment;
    const cursor = parseDateCursor(params.cursor);
    if (cursor) {
        const cursorDate = new Date(cursor.createdAt);
        query.$or = [{ createdAt: { $lt: cursorDate } }, { createdAt: cursorDate, _id: { $lt: cursor._id } }];
    }

    const docs = await Comment.find(query)
        .populate('author', PUBLIC_AUTHOR_SELECT)
        .sort({ createdAt: -1, _id: -1 })
        .limit(params.limit + 1)
        .lean();
    const page = docs.slice(0, params.limit);

    const votes =
        viewer && page.length > 0
            ? await CommentVote.find({ user: viewer._id, comment: { $in: page.map((c) => c._id) } })
                  .select('comment value')
                  .lean()
            : [];
    const voteMap = new Map(votes.map((vote) => [vote.comment.toString(), vote.value]));

    const last = page[page.length - 1];
    return {
        comments: page.map((comment) => ({
            ...comment,
            author: sanitizePublicAuthor(comment.author),
            userVote: voteMap.get(comment._id.toString()) || 0,
        })),
        pagination: {
            limit: params.limit,
            nextCursor: docs.length > params.limit && last ? encodeDateCursor(last) : null,
        },
    };
}

/** Posts a comment (or reply) and notifies the person it answers. */
export async function createComment(target: CommentTarget, content: string, user: AuthUser) {
    const { recipient: targetRecipient, meta } = await requireVisibleTarget(target, user._id.toString());
    let recipient = targetRecipient;
    let isReply = target.targetType === 'comment';
    if (isReply) {
        recipient = (await Comment.findById(target.targetId).select('author').lean())?.author;
    }
    if (target.parentComment) {
        const parent = await Comment.findById(target.parentComment).select('targetType targetId author').lean();
        if (!parent) throw new HttpError(404, 'parentComment not found');
        if (parent.targetType !== target.targetType || !sameId(parent.targetId, target.targetId)) {
            throw new HttpError(400, 'parentComment does not belong to the specified target');
        }
        // A reply goes to the person replied to, not the chapter's author.
        recipient = parent.author;
        isReply = true;
    }

    const comment = await runInTransaction(async (session) => {
        const [created] = await Comment.create(
            [
                {
                    targetType: target.targetType,
                    targetId: target.targetId,
                    author: user._id,
                    content,
                    parentComment: target.parentComment || undefined,
                },
            ],
            { session },
        );
        if (target.targetType === 'chapter') {
            await EngagementService.incrementChapterComments(target.targetId, 1, session);
        }
        return created;
    });

    if (recipient && !sameId(recipient, user._id)) {
        const snippet = content.length > SNIPPET_MAX ? `${content.slice(0, SNIPPET_MAX - 3)}...` : content;
        await notifyBestEffort(
            [
                {
                    user: recipient as Types.ObjectId,
                    type: isReply ? 'comment_reply' : 'new_comment',
                    title: user.displayName || user.username,
                    message: `${isReply ? 'replied to your comment' : `commented on your ${target.targetType}`}: "${snippet}"`,
                    metadata: { fromUserId: user._id, ...meta },
                },
            ],
            'comment create',
        );
    }

    const populated = await Comment.findById(comment._id).populate('author', PUBLIC_AUTHOR_SELECT).lean();
    return populated ? { ...populated, author: sanitizePublicAuthor(populated.author) } : null;
}

/**
 * Deletes a comment and every reply under it. Authors can delete their own;
 * moderators and admins can delete any. Returns how many comments went.
 */
export function deleteCommentThread(commentId: string, user: AuthUser) {
    return runInTransaction(async (session) => {
        const root = await Comment.findById(commentId).select('author targetType targetId').session(session).lean();
        if (!root) throw new HttpError(404, 'Comment not found');
        const isStaff = user.role === 'moderator' || user.role === 'admin';
        if (!isStaff && !sameId(root.author, user._id))
            throw new HttpError(403, 'You can only delete your own comments');

        // Replies go with it: a reply to nothing has no context, and a moderator
        // removing abuse should not leave the pile-on behind. Both reply shapes
        // the API accepts are followed.
        const doomed = [root];
        const visited = new Set<string>([String(root._id)]);
        let frontier = [root._id];
        while (frontier.length > 0) {
            const children = await Comment.find({
                $or: [{ parentComment: { $in: frontier } }, { targetType: 'comment', targetId: { $in: frontier } }],
            })
                .select('targetType targetId')
                .session(session)
                .lean();
            const unseen = children.filter((child) => !visited.has(String(child._id)));
            unseen.forEach((child) => visited.add(String(child._id)));
            doomed.push(...unseen);
            frontier = unseen.map((child) => child._id);
        }

        const ids = doomed.map((doc) => doc._id);
        await CommentVote.deleteMany({ comment: { $in: ids } }).session(session);
        await Comment.deleteMany({ _id: { $in: ids } }).session(session);
        if (root.targetType === 'chapter') {
            // Only chapter-targeted comments were counted into the chapter's stats.
            const chapterComments = doomed.filter((doc) => doc.targetType === 'chapter').length;
            await EngagementService.incrementChapterComments(String(root.targetId), -chapterComments, session);
        }
        return ids.length;
    });
}

/** Up/down vote. Voting the same way twice retracts the vote. Returns the new score and the viewer's vote. */
export async function voteOnComment(commentId: string, value: 1 | -1, user: AuthUser) {
    return runInTransaction(async (session) => {
        const comment = await Comment.findById(commentId).session(session);
        if (!comment || !(await EngagementService.ensureCommentThreadVisible(commentId, String(user._id), session))) {
            throw new HttpError(404, 'Comment not found.');
        }

        const existing = await CommentVote.findOne({ user: user._id, comment: comment._id }).session(session);
        let userVote: number;
        if (!existing) {
            await CommentVote.create([{ user: user._id, comment: comment._id, value }], { session });
            comment.likes += value;
            userVote = value;
        } else if (existing.value === value) {
            await CommentVote.deleteOne({ _id: existing._id }).session(session);
            comment.likes -= value;
            userVote = 0;
        } else {
            comment.likes += value - existing.value;
            existing.value = value;
            await existing.save({ session });
            userVote = value;
        }
        await comment.save({ session });
        return { likes: comment.likes, userVote };
    });
}

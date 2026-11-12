import { parseDateCursor } from '@/lib/api/cursor';
import { readJsonObject } from '@/lib/api/read-json';
// File: app/api/comments/route.ts
// Purpose: GET fetches comments for a target, POST creates one, DELETE removes one with its replies.
// Working: Retrieves query parameters, validates, fetches comments with author info, or creates a comment after auth.
// Used by: Frontend comment sections on stories and chapters.

import { NextRequest, NextResponse } from 'next/server';
import connectDB from '@/lib/mongodb';
import Comment from '@/lib/models/Comment';
import CommentVote from '@/lib/models/CommentVote';
import { getAuthUser } from '@/lib/middleware/auth';
import { EngagementService } from '@/lib/services/EngagementService';
import { rateLimitGuard } from '@/lib/rate-limit';
import { handleApiError } from '@/lib/api/handle-api-error';
import { normalizeUnicode } from '@/lib/utils/unicode';
import { isValidObjectId, validateStringField } from '@/lib/api/validation';
import { sanitizePublicAuthor } from '@/lib/utils/anonymization';
import { HttpError, runInTransaction } from '@/lib/api/transaction';
import { notifyBestEffort } from '@/lib/api/notify';

// Get comments for a target
export async function GET(request: NextRequest) {
    try {
        const limited = await rateLimitGuard(
            request,
            { key: 'comments:read', limit: 120, windowMs: 60_000 },
            'Too many requests. Please slow down.'
        );
        if (limited) return limited;

        await connectDB();

        const { searchParams } = new URL(request.url);
        const targetType = searchParams.get('targetType');
        const targetId = searchParams.get('targetId');
        const parentComment = searchParams.get('parentComment');
        const cursor = searchParams.get('cursor');
        const requestedLimit = parseInt(searchParams.get('limit') || '50', 10);
        const limit = Number.isFinite(requestedLimit) ? Math.min(Math.max(requestedLimit, 1), 100) : 50;
        const currentUser = await getAuthUser(request);

        if (!targetType || !targetId) {
            return NextResponse.json(
                { error: 'targetType and targetId are required' },
                { status: 400 }
            );
        }

        if (!['story', 'chapter', 'comment'].includes(targetType)) {
            return NextResponse.json({ error: 'targetType is invalid' }, { status: 400 });
        }
        if (!isValidObjectId(targetId)) {
            return NextResponse.json({ error: 'targetId is invalid' }, { status: 400 });
        }
        if (parentComment && !isValidObjectId(parentComment)) {
            return NextResponse.json({ error: 'parentComment is invalid' }, { status: 400 });
        }
        if (targetType === 'chapter') {
            const chapter = await EngagementService.ensureChapterExists(targetId, currentUser?._id?.toString());
            if (!chapter) {
                return NextResponse.json({ error: 'Chapter not found' }, { status: 404 });
            }
        }
        if (targetType === 'story') {
            const story = await EngagementService.ensureStoryExists(targetId, currentUser?._id?.toString());
            if (!story) {
                return NextResponse.json({ error: 'Story not found' }, { status: 404 });
            }
        }
        if (targetType === 'comment') {
            const isVisible = await EngagementService.ensureCommentThreadVisible(targetId, currentUser?._id?.toString());
            if (!isVisible) {
                return NextResponse.json({ error: 'Comment not found' }, { status: 404 });
            }
        }

        const query: any = {
            targetType,
            targetId,
        };

        // If parentComment is provided, get only direct replies to that comment
        // Otherwise, get ALL comments for this target (for building the tree)
        if (parentComment) {
            query.parentComment = parentComment;
        }

        const cursorData = parseDateCursor(cursor);
        if (cursorData) {
            query.$or = [
                { createdAt: { $lt: new Date(cursorData.createdAt) } },
                { createdAt: new Date(cursorData.createdAt), _id: { $lt: cursorData._id } },
            ];
        }

        const commentDocs = await Comment.find(query)
            .populate('author', 'username displayName avatar moderation role visibility')
            .sort({ createdAt: -1, _id: -1 })
            .limit(limit + 1)
            .lean();
        const comments = commentDocs.slice(0, limit);

        let voteMap = new Map<string, number>();
        if (currentUser && comments.length > 0) {
            const voteDocs = await CommentVote.find({
                user: currentUser._id,
                comment: { $in: comments.map((comment) => comment._id) },
            }).select('comment value').lean();
            voteMap = new Map(voteDocs.map((vote) => [vote.comment.toString(), vote.value]));
        }

        const commentsWithVotes = comments.map((comment: any) => ({
            ...comment,
            author: sanitizePublicAuthor(comment.author),
            userVote: voteMap.get(comment._id.toString()) || 0,
        }));

        const nextCursor = commentDocs.length > limit
            ? Buffer.from(JSON.stringify({
                createdAt: comments[comments.length - 1].createdAt.toISOString(),
                _id: comments[comments.length - 1]._id.toString()
            })).toString('base64url')
            : null;

        return NextResponse.json({ comments: commentsWithVotes, pagination: { limit, nextCursor } });
    } catch (error: any) {
        console.error('Get comments error:', error);
        return handleApiError(error, 'Failed to get comments');
    }
}

// Create a comment
export async function POST(request: NextRequest) {
    try {
        const limited = await rateLimitGuard(
            request,
            { key: 'comments:create', limit: 30, windowMs: 60_000 },
            'Too many comments. Please slow down.'
        );
        if (limited) return limited;

        await connectDB();

        const user = await getAuthUser(request);
        if (!user) {
            return NextResponse.json(
                { error: 'Authentication required' },
                { status: 401 }
            );
        }

        const body = await readJsonObject(request);
        const { targetType, targetId, content, parentComment } = body;
        const normalizedContent = typeof content === 'string' ? normalizeUnicode(content) : content;

        if (!targetType || !targetId) {
            return NextResponse.json(
                { error: 'targetType and targetId are required' },
                { status: 400 }
            );
        }
        if (!['story', 'chapter', 'comment'].includes(targetType)) {
            return NextResponse.json({ error: 'targetType is invalid' }, { status: 400 });
        }
        if (!isValidObjectId(targetId)) {
            return NextResponse.json({ error: 'targetId is invalid' }, { status: 400 });
        }
        if (parentComment && !isValidObjectId(parentComment)) {
            return NextResponse.json({ error: 'parentComment is invalid' }, { status: 400 });
        }
        // Who hears about this comment, and where the notification links to.
        let notifyUser: unknown = null;
        let isReply = false;
        const notifyMeta: Record<string, unknown> = { fromUserId: user._id };
        if (targetType === 'story') {
            const story = await EngagementService.ensureStoryExists(targetId, user._id.toString());
            if (!story) {
                return NextResponse.json({ error: 'Story not found' }, { status: 404 });
            }
            notifyUser = story.author;
            notifyMeta.storyId = story._id;
        }
        if (targetType === 'comment') {
            const isVisible = await EngagementService.ensureCommentThreadVisible(targetId, user._id.toString());
            if (!isVisible) {
                return NextResponse.json({ error: 'Comment not found' }, { status: 404 });
            }
            notifyUser = (await Comment.findById(targetId).select('author').lean())?.author;
            isReply = true;
        }
        if (targetType === 'chapter') {
            const chapter = await EngagementService.ensureChapterExists(targetId, user._id.toString());
            if (!chapter) {
                return NextResponse.json({ error: 'Chapter not found' }, { status: 404 });
            }
            notifyUser = chapter.author;
            notifyMeta.storyId = chapter.story;
            notifyMeta.chapterId = chapter._id;
        }
        if (parentComment) {
            const parent = await Comment.findById(parentComment).select('targetType targetId author').lean();
            if (!parent) {
                return NextResponse.json({ error: 'parentComment not found' }, { status: 404 });
            }
            if (
                parent.targetType !== targetType ||
                parent.targetId.toString() !== targetId.toString()
            ) {
                return NextResponse.json(
                    { error: 'parentComment does not belong to the specified target' },
                    { status: 400 }
                );
            }
            // A reply goes to the person replied to, not the chapter's author.
            notifyUser = parent.author;
            isReply = true;
        }

        const contentCheck = validateStringField(normalizedContent, { field: 'Content', max: 2000 });
        if (!contentCheck.ok) {
            return NextResponse.json({ error: contentCheck.error }, { status: 400 });
        }

        const comment = await runInTransaction(async (session) => {
            const [created] = await Comment.create([{
                targetType,
                targetId,
                author: user._id,
                content: contentCheck.value,
                parentComment: parentComment || undefined,
            }], { session });
            if (targetType === 'chapter') {
                await EngagementService.incrementChapterComments(targetId, 1, session);
            }
            return created;
        });

        if (notifyUser && String(notifyUser) !== String(user._id)) {
            const text = contentCheck.value;
            const snippet = text.length > 120 ? `${text.slice(0, 117)}...` : text;
            await notifyBestEffort([{
                user: notifyUser as any,
                type: isReply ? 'comment_reply' : 'new_comment',
                title: user.displayName || user.username,
                message: `${isReply ? 'replied to your comment' : `commented on your ${targetType}`}: "${snippet}"`,
                metadata: notifyMeta,
            }], 'comment create');
        }

        const populatedComment = await Comment.findById(comment._id)
            .populate('author', 'username displayName avatar moderation role visibility');

        return NextResponse.json(
            {
                comment: populatedComment
                    ? {
                        ...populatedComment.toObject(),
                        author: sanitizePublicAuthor((populatedComment as any).author),
                    }
                    : null,
            },
            { status: 201 }
        );
    } catch (error: any) {
        console.error('Create comment error:', error);
        return handleApiError(error, 'Failed to create comment');
    }
}

// Delete a comment and every reply under it. Authors can delete their own;
// moderators and admins can delete any.
export async function DELETE(request: NextRequest) {
    try {
        const limited = await rateLimitGuard(
            request,
            { key: 'comments:delete', limit: 30, windowMs: 60_000 },
            'Too many requests. Please slow down.'
        );
        if (limited) return limited;

        await connectDB();

        const user = await getAuthUser(request);
        if (!user) {
            return NextResponse.json(
                { error: 'Authentication required' },
                { status: 401 }
            );
        }

        const id = new URL(request.url).searchParams.get('id');
        if (!isValidObjectId(id)) {
            return NextResponse.json({ error: 'Comment id is invalid' }, { status: 400 });
        }

        const outcome = await runInTransaction(async (session) => {
            const root = await Comment.findById(id).select('author targetType targetId').session(session).lean();
            if (!root) {
                throw new HttpError(404, 'Comment not found');
            }
            const isStaff = user.role === 'moderator' || user.role === 'admin';
            if (!isStaff && root.author.toString() !== user._id.toString()) {
                throw new HttpError(403, 'You can only delete your own comments');
            }

            // Replies go with it: a reply to nothing has no context, and a
            // moderator removing abuse should not leave the pile-on behind.
            // Both reply shapes the API accepts are followed.
            const doomed = [root];
            const visited = new Set<string>([String(root._id)]);
            let frontier = [root._id];
            while (frontier.length > 0) {
                const children = await Comment.find({
                    $or: [
                        { parentComment: { $in: frontier } },
                        { targetType: 'comment', targetId: { $in: frontier } },
                    ],
                }).select('targetType targetId').session(session).lean();
                const unseen = children.filter(child => !visited.has(String(child._id)));
                unseen.forEach(child => visited.add(String(child._id)));
                doomed.push(...unseen);
                frontier = unseen.map((child) => child._id);
            }

            const ids = doomed.map((doc) => doc._id);
            await CommentVote.deleteMany({ comment: { $in: ids } }).session(session);
            await Comment.deleteMany({ _id: { $in: ids } }).session(session);
            const chapterComments = doomed.filter(doc => doc.targetType === 'chapter').length;
            if (root.targetType === 'chapter') {
                await EngagementService.incrementChapterComments(String(root.targetId), -chapterComments, session);
            }

            return {
                count: ids.length,
                // Only chapter-targeted comments were counted into the chapter's stats.
                chapterId: root.targetType === 'chapter' ? root.targetId.toString() : null,
                chapterComments: doomed.filter((doc) => doc.targetType === 'chapter').length,
            };
        });

        return NextResponse.json({ message: 'Comment deleted', deleted: outcome.count });
    } catch (error: any) {
        console.error('Delete comment error:', error);
        return handleApiError(error, 'Failed to delete comment');
    }
}

// Merge requests (pitches): the reviewer dashboard list, and accept/reject decisions.
// Routes handle HTTP (rate limit, auth, params); this module owns the queries.

import mongoose, { Types } from 'mongoose';
import MergeRequest from '@/lib/models/MergeRequest';
import Chapter from '@/lib/models/Chapter';
import Story from '@/lib/models/Story';
import type { AuthUser } from '@/lib/middleware/auth';
import { HttpError, runInTransaction } from '@/lib/api/transaction';
import { takePage } from '@/lib/api/paginate';
import { notifyBestEffort } from '@/lib/api/notify';
import { buildUniqueSlug } from '@/lib/utils/build-unique-slug';
import { getNextCanonicalBranch, getNextFanfictionBranch } from '@/lib/utils/branching';
import { hasArchivedAncestor } from '@/lib/utils/archive';
import { slugify } from '@/lib/utils/slugify';
import { sameId } from '@/lib/utils/ids';

/**
 * Load a pending merge request and everything a decision needs, refusing
 * anything the current user may not decide. Used by accept and reject,
 * inside their transactions so the checks hold under concurrency.
 */
async function loadDecidableMergeRequest(id: string, userId: mongoose.Types.ObjectId, session: mongoose.ClientSession) {
    const mergeRequest = await MergeRequest.findById(id).session(session);
    if (!mergeRequest) {
        throw new HttpError(404, 'Merge request not found');
    }
    if (mergeRequest.status !== 'pending') {
        throw new HttpError(409, 'Merge request already processed');
    }

    const [chapter, parent, story] = await Promise.all([
        Chapter.findById(mergeRequest.chapter).session(session),
        Chapter.findById(mergeRequest.targetParent).session(session),
        Story.findById(mergeRequest.story).select('slug title').session(session),
    ]);
    if (!chapter || !parent || !story) {
        throw new HttpError(404, 'Chapter not found');
    }
    if (chapter.branchType !== 'pending') {
        throw new HttpError(409, 'This submission has already been processed');
    }
    if (!sameId(parent.branchOwner, userId)) {
        throw new HttpError(403, 'Only the branch owner can review this submission');
    }

    return { mergeRequest, chapter, parent, story };
}

// Without a bound the list returns every merge request the user has ever been
// party to, each carrying four populated documents. The cursor keeps older
// ones reachable: a reviewer should never have to resolve a request to see
// what is behind it.
const PAGE_SIZE = 100;
const LIFECYCLE_STATUSES = ['pending', 'accepted', 'rejected'];

export interface ListMergeRequestsParams {
    storyId: string | null;
    submitter: string | null;
    status: string | null;
    cursor: string | null;
    includeCounts: boolean;
}

type PopulatedRequest = {
    _id: Types.ObjectId;
    status: string;
    submitter?: { _id: Types.ObjectId } | null;
    targetParent?: { branchOwner?: Types.ObjectId } | null;
    chapter?: unknown;
    story?: { author?: { _id: Types.ObjectId } | null } | null;
};

/**
 * Merge requests the user may see. Scoped to a story (its author, or the
 * user's own submissions to it) or a submitter (only themselves); otherwise the
 * dashboard view: requests on stories or branches they own, plus their own pitches.
 */
export async function listMergeRequests(user: AuthUser, params: ListMergeRequestsParams) {
    const userId = user._id.toString();
    const query: Record<string, unknown> = {
        status: params.status || { $in: LIFECYCLE_STATUSES },
    };

    if (params.storyId) {
        const story = await Story.findById(params.storyId).select('author').lean();
        if (!story) throw new HttpError(404, 'Story not found');
        if (!sameId(story.author, userId) && params.submitter !== userId) {
            throw new HttpError(403, 'Not authorized to view merge requests for this story');
        }
        query.story = params.storyId;
    } else if (params.submitter && params.submitter !== userId) {
        throw new HttpError(403, "Not authorized to view other users' merge requests");
    }
    if (params.submitter) query.submitter = params.submitter;

    if (!params.storyId && !params.submitter) {
        // Stories the user owns (canonical), chapters they own as branch owner
        // (fan-fiction), and their own outgoing pitches.
        const [ownStoryIds, ownChapterIds] = await Promise.all([
            Story.distinct('_id', { author: user._id }),
            Chapter.distinct('_id', { branchOwner: user._id }),
        ]);
        query.$or = [
            { targetParent: { $in: ownChapterIds } },
            { story: { $in: ownStoryIds } },
            { submitter: user._id },
        ];
    }

    // The cursor only narrows the page, never `query`: the counts below reuse
    // `query`, and the tab counts must not shrink as more pages load.
    const pageQuery = params.cursor ? { ...query, _id: { $lt: params.cursor } } : query;
    const docs = await MergeRequest.find(pageQuery)
        .populate({
            path: 'chapter',
            select: 'title slug story content chapterNumber author',
            populate: { path: 'author', select: 'username displayName avatar' },
        })
        .populate('targetParent', 'branchId title chapterNumber slug branchOwner')
        .populate('submitter', 'username displayName avatar')
        .populate({
            path: 'story',
            select: 'title _id author',
            populate: { path: 'author', select: '_id username displayName' },
        })
        .sort({ _id: -1 })
        .limit(PAGE_SIZE + 1)
        .lean<PopulatedRequest[]>();

    // The cursor comes from the raw page, so a page whose rows are all filtered
    // out still yields one and the list does not end early.
    const { pageDocs, hasMore, nextCursor } = takePage(docs, PAGE_SIZE);
    const mergeRequests = pageDocs
        .filter((mr) => mr.status !== 'pending' || sameId(mr.submitter, userId) || sameId(mr.story?.author, userId))
        .map((mr) => ({
            ...mr,
            contributor: mr.submitter,
            parentChapter: mr.targetParent,
            proposedChapter: mr.chapter,
            // Only the parent's owner decides; accept/reject enforce the same rule.
            canReview: mr.status === 'pending' && sameId(mr.targetParent?.branchOwner, userId),
        }));

    let counts: Record<string, number> | undefined;
    if (params.includeCounts) {
        const { status: _status, ...countsQuery } = query;
        const grouped = await MergeRequest.aggregate<{ _id: string; count: number }>([
            { $match: countsQuery },
            { $group: { _id: '$status', count: { $sum: 1 } } },
        ]);
        counts = Object.fromEntries(grouped.map((item) => [item._id, item.count]));
    }

    return { mergeRequests, counts, hasMore, nextCursor };
}

const DECISIONS = {
    accept: {
        nextBranch: getNextCanonicalBranch,
        branchType: 'canonical',
        status: 'accepted',
        notification: (chapterTitle: string, storyTitle: string) => ({
            type: 'merge_request_accepted',
            title: '✅ Your Chapter Was Accepted',
            message: `Your chapter "${chapterTitle}" was accepted into "${storyTitle}" and is now part of the main story.`,
        }),
        responseMessage: 'Merge request accepted',
    },
    reject: {
        nextBranch: getNextFanfictionBranch,
        branchType: 'fanfiction',
        status: 'rejected',
        notification: (chapterTitle: string, storyTitle: string) => ({
            type: 'merge_request_rejected',
            title: 'Your Chapter Was Published as an Alternate',
            message: `Your chapter "${chapterTitle}" was not added to the main story of "${storyTitle}". It is published as your own alternate branch, which you can keep extending.`,
        }),
        responseMessage: 'Merge request rejected - chapter published as fan-fiction',
    },
} as const;

/**
 * Decides a pending pitch. Accepting adds it to canon under the parent's owner;
 * rejecting does not delete it but publishes it as the contributor's own
 * alternate (fan-fiction) branch. Either way it becomes a visible chapter.
 */
export async function decideMergeRequest(id: string, user: AuthUser, decision: 'accept' | 'reject', reviewNotes = '') {
    const rules = DECISIONS[decision];
    const outcome = await runInTransaction(async (session) => {
        const { mergeRequest, chapter, parent, story } = await loadDecidableMergeRequest(id, user._id, session);
        if (decision === 'accept' && (parent.isArchived || (await hasArchivedAncestor(parent._id, session)))) {
            throw new HttpError(409, 'Parent chapter is archived');
        }

        const branchInfo = await rules.nextBranch(parent._id, session);
        const slug = await buildUniqueSlug({
            storyId: chapter.story.toString(),
            baseSlug: `${story.slug || 'story'}-${slugify(chapter.title)}`,
            session,
        });
        chapter.set({
            ...branchInfo,
            branchType: rules.branchType,
            // Canon belongs to the parent's owner; a rejected pitch to its contributor.
            branchOwner: decision === 'accept' ? parent.branchOwner : chapter.author,
            slug,
        });
        await chapter.save({ session });

        await Chapter.findByIdAndUpdate(
            parent._id,
            { $inc: { 'stats.continuations': 1 }, $set: { isLocked: true } },
            { session },
        );
        mergeRequest.set(
            decision === 'accept'
                ? { status: rules.status, decidedAt: new Date() }
                : { status: rules.status, reviewNotes, decidedAt: new Date() },
        );
        await mergeRequest.save({ session });
        await Story.findByIdAndUpdate(
            chapter.story,
            { $inc: { 'stats.totalChapters': 1, 'stats.totalBranches': 1 } },
            { session },
        );

        return {
            chapterId: chapter._id as Types.ObjectId,
            chapterTitle: chapter.title,
            submitter: mergeRequest.submitter,
            storyId: story._id as Types.ObjectId,
            storySlug: story.slug,
            storyTitle: story.title,
            mergeRequest: mergeRequest.toObject(),
        };
    });

    if (!sameId(outcome.submitter, user._id)) {
        await notifyBestEffort(
            [
                {
                    user: outcome.submitter,
                    ...rules.notification(outcome.chapterTitle, outcome.storyTitle || 'a story'),
                    metadata: {
                        storyId: outcome.storyId,
                        chapterId: outcome.chapterId,
                        mergeRequestId: outcome.mergeRequest._id,
                        fromUserId: user._id,
                    },
                },
            ],
            `merge request ${rules.status}`,
        );
    }

    const chapter = await Chapter.findById(outcome.chapterId).populate('author', 'username displayName avatar').lean();
    return {
        storyId: outcome.storyId.toString(),
        storySlug: outcome.storySlug,
        body: { message: rules.responseMessage, chapter, mergeRequest: outcome.mergeRequest },
    };
}

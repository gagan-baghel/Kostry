import mongoose from 'mongoose';
import MergeRequest from '@/lib/models/MergeRequest';
import Chapter from '@/lib/models/Chapter';
import Story from '@/lib/models/Story';
import { HttpError } from '@/lib/api/transaction';

/**
 * Load a pending merge request and everything a decision needs, refusing
 * anything the current user may not decide. Used by accept and reject,
 * inside their transactions so the checks hold under concurrency.
 */
export async function loadDecidableMergeRequest(
    id: string,
    userId: mongoose.Types.ObjectId,
    session: mongoose.ClientSession
) {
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
    if (parent.branchOwner.toString() !== userId.toString()) {
        throw new HttpError(403, 'Only the branch owner can review this submission');
    }

    return { mergeRequest, chapter, parent, story };
}


// Creating every chapter after chapter 1 (POST /api/chapters). Chapter 1 is created with its story.
// Three paths: the story author writes canon; contributors pitch (pending + merge request) or self-publish fan-fiction.

import mongoose, { type Types } from 'mongoose';
import Chapter, { type IChapter } from '@/lib/models/Chapter';
import Story, { type IStory } from '@/lib/models/Story';
import MergeRequest from '@/lib/models/MergeRequest';
import User from '@/lib/models/User';
import type { AuthUser } from '@/lib/middleware/auth';
import { HttpError, runInTransaction } from '@/lib/api/transaction';
import { notifyBestEffort, notifyFollowers } from '@/lib/api/notify';
import { hasArchivedAncestor } from '@/lib/utils/archive';
import { buildUniqueSlug } from '@/lib/utils/build-unique-slug';
import { slugify } from '@/lib/utils/slugify';
import { normalizeTitle } from '@/lib/utils/normalize-title';
import { isUserAccessBlocked } from '@/lib/utils/anonymization';
import { sameId } from '@/lib/utils/ids';
import {
    type BranchInfo,
    childBaseNumber,
    getNextCanonicalBranch,
    getNextFanfictionBranch,
    promoteLineageToCanonical,
    promotionNotifications,
} from '@/lib/utils/branching';

export interface CreateChapterInput {
    storyId: string;
    parentChapterId: string;
    title: string;
    content: string;
    submitForMerge?: boolean;
    branchType?: 'canonical' | 'fanfiction';
}

export interface CreatedChapter {
    chapterId: Types.ObjectId;
    story: { _id: Types.ObjectId; slug: string };
    extra: Record<string, unknown>;
}

async function ensureUniqueTitleUnderParent(
    storyId: string,
    parentChapterId: string,
    title: string,
    session: mongoose.ClientSession,
) {
    const existing = await Chapter.findOne(
        { story: storyId, parentChapter: parentChapterId, titleNormalized: normalizeTitle(title) },
        undefined,
        { session },
    ).lean();
    if (existing) {
        // 409, not 400: the request is well-formed, it lost a race for a name.
        throw new HttpError(409, 'A chapter with this title already exists under the same parent');
    }
}

/**
 * Re-read the parent inside the transaction and refuse anything that cannot be
 * continued. The pre-transaction checks give fast, friendly errors; these are
 * the ones that hold under concurrency.
 */
async function loadContinuableParent(parentChapterId: string, session: mongoose.ClientSession) {
    const parent = await Chapter.findById(parentChapterId).session(session);
    if (!parent) throw new HttpError(404, 'Parent chapter not found');
    if (parent.isArchived || (await hasArchivedAncestor(parent._id, session))) {
        throw new HttpError(409, 'Parent chapter is archived');
    }
    return parent;
}

/** Inserts a published child chapter and bumps the parent/story counters. */
async function insertPublishedChild(params: {
    session: mongoose.ClientSession;
    storyId: string;
    parentId: Types.ObjectId;
    author: Types.ObjectId;
    branchOwner: Types.ObjectId;
    branchType: 'canonical' | 'fanfiction';
    branchInfo: BranchInfo;
    slugPrefix: string;
    title: string;
    content: string;
}) {
    const { session } = params;
    const slug = await buildUniqueSlug({
        storyId: params.storyId,
        baseSlug: `${params.slugPrefix}-${slugify(params.title)}`,
        session,
    });
    const [created] = await Chapter.create(
        [
            {
                story: params.storyId,
                author: params.author,
                title: params.title,
                slug,
                content: params.content,
                ...params.branchInfo,
                parentChapter: params.parentId,
                branchType: params.branchType,
                branchOwner: params.branchOwner,
            },
        ],
        { session },
    );

    await Chapter.findByIdAndUpdate(
        params.parentId,
        { $inc: { 'stats.continuations': 1 }, $set: { isLocked: true } },
        { session },
    );
    await Story.findByIdAndUpdate(
        params.storyId,
        { $inc: { 'stats.totalChapters': 1, 'stats.totalBranches': 1 } },
        { session },
    );
    return created._id as Types.ObjectId;
}

/** Fast pre-transaction checks with friendly errors. */
async function loadCreationTargets(input: CreateChapterInput, user: AuthUser) {
    const story = await Story.findById(input.storyId);
    if (!story) throw new HttpError(404, 'Story not found');

    const isStoryAuthor = sameId(story.author, user._id);
    if (story.status === 'archived') {
        throw new HttpError(409, 'This story is archived and no longer accepts new chapters');
    }
    if (story.status !== 'published' && !isStoryAuthor) throw new HttpError(404, 'Story not found');

    const parent = await Chapter.findById(input.parentChapterId);
    // A parent from a different story would graft this chapter onto another
    // story's tree. Treat it as not found rather than trusting the body.
    if (!parent || !sameId(parent.story, story._id)) throw new HttpError(404, 'Parent chapter not found');
    if (parent.branchType === 'pending') {
        throw new HttpError(409, 'That chapter is still waiting for review and cannot be continued yet');
    }
    if (parent.isArchived || (await hasArchivedAncestor(parent._id))) {
        throw new HttpError(409, 'Cannot create a chapter under an archived path');
    }
    return { story, parent, isStoryAuthor };
}

type StoryDoc = mongoose.HydratedDocument<IStory>;
type ParentChapter = mongoose.HydratedDocument<IChapter>;

/** Story author: straight into canon. Extending a fan-fiction path adopts that path into canon first. */
async function createCanonicalChapter(
    input: CreateChapterInput,
    user: AuthUser,
    story: StoryDoc,
    parent: ParentChapter,
) {
    const { chapterId, promoted } = await runInTransaction(async (session) => {
        await loadContinuableParent(input.parentChapterId, session);
        await ensureUniqueTitleUnderParent(input.storyId, input.parentChapterId, input.title, session);
        const promoted = await promoteLineageToCanonical(parent._id, user._id, session);
        const chapterId = await insertPublishedChild({
            session,
            storyId: input.storyId,
            parentId: parent._id,
            author: user._id,
            branchOwner: story.author,
            branchType: 'canonical',
            branchInfo: await getNextCanonicalBranch(parent._id, session),
            slugPrefix: story.slug || 'story',
            title: input.title,
            content: input.content,
        });
        return { chapterId, promoted };
    });

    await notifyBestEffort(
        promotionNotifications(promoted, { storyId: input.storyId, storyTitle: story.title, promotedBy: user._id }),
        'chapter create: adopted into canon',
    );
    await notifyFollowers(user, {
        type: 'new_chapter',
        message: `added "${input.title}" to "${story.title}".`,
        metadata: { storyId: story._id, chapterId },
    });
    return { chapterId, extra: { message: 'Chapter added to canonical story' } };
}

/** Contributor pitch: a pending chapter plus a merge request for the parent's owner to review. */
async function createPitch(input: CreateChapterInput, user: AuthUser, story: StoryDoc, parent: ParentChapter) {
    // Fan-fiction paths are their own timelines; only the story author can
    // bring one into canon (by extending or promoting it).
    if (parent.branchType === 'fanfiction') {
        throw new HttpError(
            400,
            'Chapters that continue an alternate path cannot be submitted to the main story. Publish it as an alternate instead.',
        );
    }
    // Pitches are reviewed by the story author. A deleted or banned author can
    // never decide one, so it would wait forever.
    const storyAuthor = await User.findById(story.author).select('moderation').lean();
    if (isUserAccessBlocked(storyAuthor)) {
        throw new HttpError(
            409,
            'This story’s author is no longer active, so pitches can’t be reviewed. Publish it as an alternate branch instead.',
        );
    }
    const existingRequest = await MergeRequest.exists({
        story: input.storyId,
        targetParent: input.parentChapterId,
        submitter: user._id,
        status: 'pending',
    });
    if (existingRequest) {
        throw new HttpError(409, 'You already have a pending submission for this chapter. Please wait for review.');
    }

    const { chapterId, mergeRequest } = await runInTransaction(async (session) => {
        const fresh = await loadContinuableParent(input.parentChapterId, session);
        await ensureUniqueTitleUnderParent(input.storyId, input.parentChapterId, input.title, session);
        const slug = await buildUniqueSlug({
            storyId: input.storyId,
            baseSlug: `${slugify(input.title)}-pending`,
            session,
        });
        const baseChapterNumber = childBaseNumber(fresh);

        // Placeholder numbers: the real ones are claimed when the author
        // accepts (canonical) or rejects (fan-fiction) the submission.
        const [created] = await Chapter.create(
            [
                {
                    story: input.storyId,
                    author: user._id,
                    title: input.title,
                    slug,
                    content: input.content,
                    chapterNumber: `${baseChapterNumber}-pending`,
                    baseChapterNumber,
                    branchId: `${fresh.branchId}-pending-${new mongoose.Types.ObjectId()}`,
                    parentChapter: fresh._id,
                    branchType: 'pending',
                    branchOwner: fresh.branchOwner, // The parent's owner reviews it
                },
            ],
            { session },
        );

        const [mergeRequest] = await MergeRequest.create(
            [
                {
                    story: input.storyId,
                    chapter: created._id,
                    targetParent: fresh._id,
                    submitter: user._id,
                    status: 'pending',
                },
            ],
            { session },
        );
        return { chapterId: created._id as Types.ObjectId, mergeRequest };
    });

    // The reviewer used to find out only by opening the dashboard.
    await notifyBestEffort(
        [
            {
                user: parent.branchOwner,
                type: 'merge_request_received',
                title: user.displayName || user.username,
                message: `pitched a chapter, "${input.title}", for "${story.title}". Review it in your dashboard.`,
                metadata: { storyId: story._id, mergeRequestId: mergeRequest._id, fromUserId: user._id },
            },
        ],
        'chapter create: pitch received',
    );

    return { chapterId, extra: { mergeRequest, message: 'Chapter submitted for review' } };
}

/** Contributor self-publish: a fan-fiction chapter owned by the contributor. */
async function createFanfiction(input: CreateChapterInput, user: AuthUser, story: StoryDoc, parent: ParentChapter) {
    const chapterId = await runInTransaction(async (session) => {
        await loadContinuableParent(input.parentChapterId, session);
        await ensureUniqueTitleUnderParent(input.storyId, input.parentChapterId, input.title, session);
        return insertPublishedChild({
            session,
            storyId: input.storyId,
            parentId: parent._id,
            author: user._id,
            branchOwner: user._id,
            branchType: 'fanfiction',
            branchInfo: await getNextFanfictionBranch(parent._id, session),
            slugPrefix: story.slug || 'story',
            title: input.title,
            content: input.content,
        });
    });

    // "Someone continued your story" is the moment that brings authors back.
    const branchAudience = new Map(
        [story.author, parent.author].filter((id) => !sameId(id, user._id)).map((id) => [id.toString(), id]),
    );
    await notifyBestEffort(
        Array.from(branchAudience.values()).map((recipient) => ({
            user: recipient,
            type: 'new_branch',
            title: user.displayName || user.username,
            message: `continued "${story.title}" with an alternate chapter, "${input.title}".`,
            metadata: { storyId: story._id, chapterId, fromUserId: user._id },
        })),
        'chapter create: new branch',
    );
    // Their own followers too, minus anyone just told above.
    await notifyFollowers(
        user,
        {
            type: 'new_chapter',
            message: `continued "${story.title}" with "${input.title}".`,
            metadata: { storyId: story._id, chapterId },
        },
        Array.from(branchAudience.keys()),
    );

    return { chapterId, extra: {} };
}

/**
 * Creates every chapter after chapter 1. Three paths:
 *   - story author  -> canonical chapter, published immediately
 *   - contributor   -> pending chapter + merge request (`submitForMerge`)
 *   - contributor   -> fan-fiction chapter, published under their own ownership
 */
export async function createChapter(input: CreateChapterInput, user: AuthUser): Promise<CreatedChapter> {
    const { story, parent, isStoryAuthor } = await loadCreationTargets(input, user);
    const storyRef = { _id: story._id as Types.ObjectId, slug: story.slug };

    if (isStoryAuthor) {
        return { story: storyRef, ...(await createCanonicalChapter(input, user, story, parent)) };
    }

    const settings = story.collaborationSettings || {};
    if (settings.allowContributions === false) throw new HttpError(403, 'Contributions are disabled for this story');
    const allowed = settings.allowedContributors || [];
    if (allowed.length > 0 && !allowed.some((id) => sameId(id, user._id))) {
        throw new HttpError(403, 'You are not an allowed contributor for this story');
    }

    if (input.submitForMerge) {
        return { story: storyRef, ...(await createPitch(input, user, story, parent)) };
    }
    if (settings.requireApproval && input.branchType !== 'fanfiction') {
        throw new HttpError(400, 'This story requires approval for contributions. Please submit for review.');
    }
    return { story: storyRef, ...(await createFanfiction(input, user, story, parent)) };
}

export function getChapterWithAuthor(chapterId: Types.ObjectId | string) {
    return Chapter.findById(chapterId).populate('author', 'username displayName avatar').lean();
}

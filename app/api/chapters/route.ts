import { readJsonObject } from '@/lib/api/read-json';
// File: app/api/chapters/route.ts
// Purpose: Creates every chapter after chapter 1 (chapter 1 is created together with its story).
// Working: Validates input and permissions, then takes one of three paths:
//   - story author  -> canonical chapter, published immediately
//   - contributor   -> pending chapter + merge request for the author to review
//   - contributor   -> fan-fiction chapter, published immediately under their own ownership
// Used by: The contribute page.

import { NextRequest, NextResponse } from 'next/server';
import mongoose from 'mongoose';
import connectDB from '@/lib/mongodb';
import Chapter from '@/lib/models/Chapter';
import Story from '@/lib/models/Story';
import MergeRequest from '@/lib/models/MergeRequest';
import User from '@/lib/models/User';
import { getAuthUser } from '@/lib/middleware/auth';
import { isUserAccessBlocked } from '@/lib/utils/anonymization';
import {
    childBaseNumber,
    getNextCanonicalBranch,
    getNextFanfictionBranch,
    promoteLineageToCanonical,
    promotionNotifications,
} from '@/lib/utils/branching';
import { handleApiError } from '@/lib/api/handle-api-error';
import { normalizeUnicode } from '@/lib/utils/unicode';
import { normalizeTitle } from '@/lib/utils/normalize-title';
import { isValidObjectId, validateStringField } from '@/lib/api/validation';
import { rateLimitGuard } from '@/lib/rate-limit';
import { HttpError, runInTransaction } from '@/lib/api/transaction';
import { hasArchivedAncestor } from '@/lib/utils/archive';
import { buildUniqueSlug } from '@/lib/utils/build-unique-slug';
import { slugify } from '@/lib/utils/slugify';
import { notifyBestEffort, notifyFollowers } from '@/lib/api/notify';
import { revalidateChapter } from '@/lib/cache-tags';

async function ensureUniqueTitleUnderParent(params: {
    storyId: string;
    parentChapterId: string;
    title: string;
    session?: mongoose.ClientSession;
}) {
    const existing = await Chapter.findOne(
        {
            story: params.storyId,
            parentChapter: params.parentChapterId,
            titleNormalized: normalizeTitle(params.title),
        },
        undefined,
        params.session ? { session: params.session } : undefined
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
    if (!parent) {
        throw new HttpError(404, 'Parent chapter not found');
    }
    if (parent.isArchived || await hasArchivedAncestor(parent._id, session)) {
        throw new HttpError(409, 'Parent chapter is archived');
    }
    return parent;
}

export async function POST(request: NextRequest) {
    try {
        const limited = await rateLimitGuard(
            request,
            { key: 'chapters:create', limit: 20, windowMs: 60_000 },
            'Too many chapter submissions. Please slow down.'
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
        const { storyId, parentChapterId, title, content, submitForMerge, branchType } = body;
        const normalizedTitle = typeof title === 'string' ? normalizeUnicode(title) : title;
        const normalizedContent = typeof content === 'string' ? normalizeUnicode(content) : content;

        // Validation
        if (!storyId || !isValidObjectId(storyId)) {
            return NextResponse.json({ error: 'Story ID is invalid' }, { status: 400 });
        }
        // Chapter 1 only ever comes into existence with its story (POST
        // /api/stories), and it cannot be deleted. Everything created here
        // continues an existing chapter, so a parent is mandatory.
        if (!parentChapterId || !isValidObjectId(parentChapterId)) {
            return NextResponse.json(
                { error: 'Choose the chapter you are continuing from' },
                { status: 400 }
            );
        }

        const titleCheck = validateStringField(normalizedTitle, { field: 'Title', max: 200 });
        if (!titleCheck.ok) {
            return NextResponse.json({ error: titleCheck.error }, { status: 400 });
        }
        const contentCheck = validateStringField(normalizedContent, { field: 'Content', max: 20000 });
        if (!contentCheck.ok) {
            return NextResponse.json({ error: contentCheck.error }, { status: 400 });
        }
        const safeTitle = titleCheck.value;
        const safeContent = contentCheck.value;
        if (submitForMerge !== undefined && typeof submitForMerge !== 'boolean') {
            return NextResponse.json({ error: 'submitForMerge must be a boolean' }, { status: 400 });
        }
        if (branchType !== undefined && branchType !== 'canonical' && branchType !== 'fanfiction') {
            return NextResponse.json({ error: 'branchType must be canonical or fanfiction' }, { status: 400 });
        }

        const story = await Story.findById(storyId);
        if (!story) {
            return NextResponse.json({ error: 'Story not found' }, { status: 404 });
        }

        const isStoryAuthor = story.author.toString() === user._id.toString();
        if (story.status === 'archived') {
            return NextResponse.json(
                { error: 'This story is archived and no longer accepts new chapters' },
                { status: 409 }
            );
        }
        if (story.status !== 'published' && !isStoryAuthor) {
            return NextResponse.json({ error: 'Story not found' }, { status: 404 });
        }

        const parentChapter = await Chapter.findById(parentChapterId);
        // A parent from a different story would graft this chapter onto another
        // story's tree. Treat it as not found rather than trusting the body.
        if (!parentChapter || parentChapter.story.toString() !== story._id.toString()) {
            return NextResponse.json({ error: 'Parent chapter not found' }, { status: 404 });
        }
        if (parentChapter.branchType === 'pending') {
            return NextResponse.json(
                { error: 'That chapter is still waiting for review and cannot be continued yet' },
                { status: 409 }
            );
        }
        if (parentChapter.isArchived || await hasArchivedAncestor(parentChapter._id)) {
            return NextResponse.json(
                { error: 'Cannot create a chapter under an archived path' },
                { status: 409 }
            );
        }

        const storySlugPrefix = story.slug || 'story';
        const respond = async (chapterId: mongoose.Types.ObjectId, extra: Record<string, unknown> = {}) => {
            const populatedChapter = await Chapter.findById(chapterId)
                .populate('author', 'username displayName avatar')
                .lean();
            revalidateChapter({
                storyId: story._id.toString(),
                storySlug: story.slug,
                chapterSlug: (populatedChapter as { slug?: string } | null)?.slug,
            });
            return NextResponse.json({ chapter: populatedChapter, ...extra }, { status: 201 });
        };

        // Story author: straight into canon. Extending a fan-fiction path adopts
        // that path into canon first.
        if (isStoryAuthor) {
            const { chapterId, promoted } = await runInTransaction(async (session) => {
                await loadContinuableParent(parentChapterId, session);
                await ensureUniqueTitleUnderParent({ storyId, parentChapterId, title: safeTitle, session });

                const promoted = await promoteLineageToCanonical(parentChapter._id, user._id, session);
                const branchInfo = await getNextCanonicalBranch(parentChapter._id, session);
                const slug = await buildUniqueSlug({
                    storyId,
                    baseSlug: `${storySlugPrefix}-${slugify(safeTitle)}`,
                    session,
                });

                const [created] = await Chapter.create([{
                    story: storyId,
                    author: user._id,
                    title: safeTitle,
                    slug,
                    content: safeContent,
                    ...branchInfo,
                    parentChapter: parentChapter._id,
                    branchType: 'canonical',
                    branchOwner: story.author,
                }], { session });

                await Chapter.findByIdAndUpdate(
                    parentChapter._id,
                    { $inc: { 'stats.continuations': 1 }, $set: { isLocked: true } },
                    { session }
                );
                await Story.findByIdAndUpdate(
                    storyId,
                    { $inc: { 'stats.totalChapters': 1, 'stats.totalBranches': 1 } },
                    { session }
                );

                return { chapterId: created._id, promoted };
            });

            await notifyBestEffort(
                promotionNotifications(promoted, { storyId, storyTitle: story.title, promotedBy: user._id }),
                'chapter create: adopted into canon'
            );

            await notifyFollowers(user, {
                type: 'new_chapter',
                message: `added "${safeTitle}" to "${story.title}".`,
                metadata: { storyId: story._id, chapterId },
            });

            return respond(chapterId, { message: 'Chapter added to canonical story' });
        }

        // Contributors from here on.
        const settings = story.collaborationSettings || {};
        if (settings.allowContributions === false) {
            return NextResponse.json({ error: 'Contributions are disabled for this story' }, { status: 403 });
        }
        const allowedContributors = settings.allowedContributors || [];
        if (
            allowedContributors.length > 0 &&
            !allowedContributors.some((id) => id.toString() === user._id.toString())
        ) {
            return NextResponse.json({ error: 'You are not an allowed contributor for this story' }, { status: 403 });
        }

        if (submitForMerge) {
            // Fan-fiction paths are their own timelines; only the story author
            // can bring one into canon (by extending or promoting it).
            if (parentChapter.branchType === 'fanfiction') {
                return NextResponse.json(
                    { error: 'Chapters that continue an alternate path cannot be submitted to the main story. Publish it as an alternate instead.' },
                    { status: 400 }
                );
            }

            // Pitches are reviewed by the story author. A deleted or banned
            // author can never decide one, so it would wait forever.
            const storyAuthor = await User.findById(story.author).select('moderation').lean();
            if (isUserAccessBlocked(storyAuthor)) {
                return NextResponse.json(
                    { error: 'This story’s author is no longer active, so pitches can’t be reviewed. Publish it as an alternate branch instead.' },
                    { status: 409 }
                );
            }

            const existingRequest = await MergeRequest.exists({
                story: storyId,
                targetParent: parentChapterId,
                submitter: user._id,
                status: 'pending',
            });
            if (existingRequest) {
                return NextResponse.json(
                    { error: 'You already have a pending submission for this chapter. Please wait for review.' },
                    { status: 409 }
                );
            }

            const { chapterId, mergeRequest } = await runInTransaction(async (session) => {
                const parent = await loadContinuableParent(parentChapterId, session);
                await ensureUniqueTitleUnderParent({ storyId, parentChapterId, title: safeTitle, session });

                const slug = await buildUniqueSlug({
                    storyId,
                    baseSlug: `${slugify(safeTitle)}-pending`,
                    session,
                });
                const baseChapterNumber = childBaseNumber(parent);

                // Placeholder numbers: the real ones are claimed when the author
                // accepts (canonical) or rejects (fan-fiction) the submission.
                const [created] = await Chapter.create([{
                    story: storyId,
                    author: user._id,
                    title: safeTitle,
                    slug,
                    content: safeContent,
                    chapterNumber: `${baseChapterNumber}-pending`,
                    baseChapterNumber,
                    branchId: `${parent.branchId}-pending-${new mongoose.Types.ObjectId()}`,
                    parentChapter: parent._id,
                    branchType: 'pending',
                    branchOwner: parent.branchOwner, // The parent's owner reviews it
                }], { session });

                const [mergeRequest] = await MergeRequest.create([{
                    story: storyId,
                    chapter: created._id,
                    targetParent: parent._id,
                    submitter: user._id,
                    status: 'pending',
                }], { session });

                return { chapterId: created._id, mergeRequest };
            });

            // The reviewer used to find out only by opening the dashboard.
            await notifyBestEffort([{
                user: parentChapter.branchOwner,
                type: 'merge_request_received',
                title: user.displayName || user.username,
                message: `pitched a chapter, "${safeTitle}", for "${story.title}". Review it in your dashboard.`,
                metadata: { storyId: story._id, mergeRequestId: mergeRequest._id, fromUserId: user._id },
            }], 'chapter create: pitch received');

            return respond(chapterId, { mergeRequest, message: 'Chapter submitted for review' });
        }

        if (settings.requireApproval && branchType !== 'fanfiction') {
            return NextResponse.json(
                { error: 'This story requires approval for contributions. Please submit for review.' },
                { status: 400 }
            );
        }

        // Self-publish as fan-fiction, owned by the contributor.
        const chapterId = await runInTransaction(async (session) => {
            await loadContinuableParent(parentChapterId, session);
            await ensureUniqueTitleUnderParent({ storyId, parentChapterId, title: safeTitle, session });

            const branchInfo = await getNextFanfictionBranch(parentChapter._id, session);
            const slug = await buildUniqueSlug({
                storyId,
                baseSlug: `${storySlugPrefix}-${slugify(safeTitle)}`,
                session,
            });

            const [created] = await Chapter.create([{
                story: storyId,
                author: user._id,
                title: safeTitle,
                slug,
                content: safeContent,
                ...branchInfo,
                parentChapter: parentChapter._id,
                branchType: 'fanfiction',
                branchOwner: user._id,
            }], { session });

            await Chapter.findByIdAndUpdate(
                parentChapter._id,
                { $inc: { 'stats.continuations': 1 }, $set: { isLocked: true } },
                { session }
            );
            await Story.findByIdAndUpdate(
                storyId,
                { $inc: { 'stats.totalChapters': 1, 'stats.totalBranches': 1 } },
                { session }
            );

            return created._id;
        });

        // "Someone continued your story" is the moment that brings authors back.
        const branchAudience = new Map(
            [story.author, parentChapter.author]
                .filter((id) => id.toString() !== user._id.toString())
                .map((id) => [id.toString(), id])
        );
        await notifyBestEffort(
            Array.from(branchAudience.values()).map((recipient) => ({
                user: recipient,
                type: 'new_branch',
                title: user.displayName || user.username,
                message: `continued "${story.title}" with an alternate chapter, "${safeTitle}".`,
                metadata: { storyId: story._id, chapterId, fromUserId: user._id },
            })),
            'chapter create: new branch'
        );
        // Their own followers too, minus anyone just told above.
        await notifyFollowers(user, {
            type: 'new_chapter',
            message: `continued "${story.title}" with "${safeTitle}".`,
            metadata: { storyId: story._id, chapterId },
        }, Array.from(branchAudience.keys()));

        return respond(chapterId);
    } catch (error: any) {
        console.error('Create chapter error:', error);
        return handleApiError(error, 'Failed to create chapter');
    }
}

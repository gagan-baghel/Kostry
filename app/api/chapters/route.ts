// File: app/api/chapters/route.ts
// Purpose: Handles creating new chapters, including validation, merge requests, and fan‑fiction branching.
// Working: Validates input, checks permissions, creates Chapter 1 or subsequent chapters, optionally creates merge requests, and updates story stats.
// Used by: Frontend chapter creation forms and APIs for submitting new chapters.

import { NextRequest, NextResponse } from 'next/server';
import mongoose from 'mongoose';
import connectDB from '@/lib/mongodb';
import Chapter from '@/lib/models/Chapter';
import Story from '@/lib/models/Story';
import MergeRequest from '@/lib/models/MergeRequest';
import { getAuthUser } from '@/lib/middleware/auth';
import { getNextCanonicalBranch, getNextFanfictionBranch, promoteLineageToCanonical } from '@/lib/utils/branching';
import { handleApiError } from '@/lib/api/handle-api-error';
import { normalizeUnicode } from '@/lib/utils/unicode';
import { normalizeTitle } from '@/lib/utils/normalize-title';
import { isValidObjectId, validateStringField } from '@/lib/api/validation';
import { rateLimitGuard } from '@/lib/rate-limit';
import { HttpError, runInTransaction } from '@/lib/api/transaction';
import { hasArchivedAncestor } from '@/lib/utils/archive';
import { buildUniqueSlug } from '@/lib/utils/build-unique-slug';
import { revalidateChapter } from '@/lib/cache-tags';

async function ensureUniqueTitleUnderParent(params: {
    storyId: string;
    parentChapterId: string | null;
    title: string;
    session?: mongoose.ClientSession;
}) {
    const safeTitle = normalizeTitle(params.title);
    const existing = await Chapter.findOne(
        {
            story: params.storyId,
            parentChapter: params.parentChapterId ? params.parentChapterId : null,
            titleNormalized: safeTitle,
        },
        undefined,
        params.session ? { session: params.session } : undefined
    ).lean();

    if (existing) {
        // 409, not 400: the request is well-formed, it lost a race for a name.
        // This used to be a bare Error that the root path caught and reported as
        // 400 while the other two paths string-matched into a 409 — same
        // condition, two answers, depending on which branch you were in.
        throw new HttpError(409, 'A chapter with this title already exists under the same parent');
    }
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

        const body = await request.json();
        const { storyId, parentChapterId, title, content, submitForMerge, branchType } = body;
        const normalizedTitle = typeof title === 'string' ? normalizeUnicode(title) : title;
        const normalizedContent = typeof content === 'string' ? normalizeUnicode(content) : content;

        // Validation
        if (!storyId || !isValidObjectId(storyId)) {
            return NextResponse.json({ error: 'Story ID is invalid' }, { status: 400 });
        }
        if (parentChapterId && !isValidObjectId(parentChapterId)) {
            return NextResponse.json({ error: 'Parent chapter ID is invalid' }, { status: 400 });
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

        // Get story
        const story = await Story.findById(storyId);
        if (!story) {
            return NextResponse.json(
                { error: 'Story not found' },
                { status: 404 }
            );
        }

        // If this is Chapter 1 (no parent)
        if (!parentChapterId) {
            // Check if user is the story author
            if (story.author.toString() !== user._id.toString()) {
                return NextResponse.json(
                    { error: 'Only the story author can create Chapter 1' },
                    { status: 403 }
                );
            }

            await ensureUniqueTitleUnderParent({
                storyId,
                parentChapterId: null,
                title: safeTitle,
            });

            // Check if a root chapter already exists. Match on parentChapter rather
            // than branchId '1' so legacy/imported roots carrying some other branchId
            // are still recognised as the story's first chapter.
            const existingChapter1 = await Chapter.findOne({
                story: storyId,
                parentChapter: null,
            });

            if (existingChapter1) {
                return NextResponse.json(
                    { error: 'Chapter 1 already exists' },
                    { status: 400 }
                );
            }

            // Validate sequence
            const { validateChapterSequence } = await import('@/lib/utils/branching');
            const isValidSequence = await validateChapterSequence(parentChapterId, storyId);

            if (!isValidSequence) {
                return NextResponse.json(
                    { error: 'Invalid chapter sequence: Parent chapter not found or invalid progression' },
                    { status: 400 }
                );
            }

            // Create Chapter 1
            const { slugify } = await import('@/lib/utils/slugify');
            const baseSlug = `${story.slug ? story.slug : 'story'}-${slugify(safeTitle)}`;
            const chapterSlug = await buildUniqueSlug({
                storyId,
                baseSlug,
            });

            const chapter = await Chapter.create({
                story: storyId,
                author: user._id,
                title: safeTitle,
                slug: chapterSlug,
                content: safeContent,
                chapterNumber: '1', // String format
                baseChapterNumber: 1, // Sequential number
                branchId: '1',
                parentChapter: null,
                branchType: 'canonical',
                branchOwner: user._id,
            });

            // Update story stats atomically to prevent race conditions
            await Story.findByIdAndUpdate(storyId, {
                $inc: { 'stats.totalChapters': 1, 'stats.totalBranches': 1 },
                $set: { status: 'published' }
            });

            const populatedChapter = await Chapter.findById(chapter._id)
                .populate('author', 'username displayName avatar')
                .lean();

            revalidateChapter({ storyId, storySlug: story.slug, chapterSlug: (populatedChapter as any)?.slug });

            return NextResponse.json(
                { chapter: populatedChapter },
                { status: 201 }
            );
        }

        // For chapters after Chapter 1
        const parentChapter = await Chapter.findById(parentChapterId);
        if (!parentChapter) {
            return NextResponse.json(
                { error: 'Parent chapter not found' },
                { status: 404 }
            );
        }
        if (await hasArchivedAncestor(parentChapter._id)) {
            return NextResponse.json(
                { error: 'Cannot create a chapter under an archived path' },
                { status: 400 }
            );
        }

        const baseChapterNumber = (parentChapter.baseChapterNumber || (parseInt(parentChapter.chapterNumber) || 0)) + 1;

        // CHECK: Is user the story author?
        const isStoryAuthor = story.author.toString() === user._id.toString();

        // Enforce collaboration settings for non-authors
        if (!isStoryAuthor) {
            const settings = story.collaborationSettings || {};
            const allowContributions = settings.allowContributions !== false;
            const allowedContributors = settings.allowedContributors || [];

            if (!allowContributions) {
                return NextResponse.json(
                    { error: 'Contributions are disabled for this story' },
                    { status: 403 }
                );
            }

            if (allowedContributors.length > 0) {
                const isAllowed = allowedContributors.some(
                    (id: any) => id.toString() === user._id.toString()
                );
                if (!isAllowed) {
                    return NextResponse.json(
                        { error: 'You are not an allowed contributor for this story' },
                        { status: 403 }
                    );
                }
            }

            const isFanfictionRequest = branchType === 'fanfiction';

            if (settings.requireApproval && !submitForMerge && !isFanfictionRequest) {
                return NextResponse.json(
                    { error: 'This story requires approval for contributions. Please submit for review.' },
                    { status: 400 }
                );
            }
        }

        // VALIDATION: Prevent merge requests from fan-fiction branches
        // Fan-fiction branches are separate timelines and cannot submit to canon
        // unless the story author extends that exact path
        if (submitForMerge && parentChapter.branchType === 'fanfiction' && !isStoryAuthor) {
            return NextResponse.json(
                { error: 'Cannot submit merge requests from fan-fiction branches. Independent fan-fiction branches are self-contained timelines and cannot submit to canon unless the story author extends this path.' },
                { status: 400 }
            );
        }

        // If user is the story author, add chapter directly to canonical branch
        if (isStoryAuthor) {
            const { slugify } = await import('@/lib/utils/slugify');
            const baseSlug = `${story.slug || 'story'}-${slugify(safeTitle)}`;

            const chapter = await runInTransaction(async (session) => {
                // STEP 1: Validate branch consistency (MUST be first step in transaction)
                const parentChapter = parentChapterId ? await Chapter.findById(parentChapterId).session(session) : null;
                const baseChapterNumber = parentChapter
                    ? (parentChapter.baseChapterNumber || (parseInt(parentChapter.chapterNumber) || 0)) + 1
                    : 1;
                if (parentChapter?.isArchived || (parentChapter && await hasArchivedAncestor(parentChapter._id, session))) {
                    throw new HttpError(409, 'Parent chapter is archived');
                }

                const { validateBranchConsistency } = await import('@/lib/utils/branching');
                const isValid = await validateBranchConsistency(storyId, baseChapterNumber, 'canonical');

                if (!isValid) {
                    throw new Error('Branch consistency validation failed: canonical numbering gap detected');
                }

                await ensureUniqueTitleUnderParent({
                    storyId,
                    parentChapterId,
                    title: safeTitle,
                    session,
                });

                // STEP 2: AUTO-PROMOTION (if extending non-canonical chapter)
                if (parentChapterId) {
                    await promoteLineageToCanonical(parentChapterId, user._id, storyId, session);
                }

                // STEP 3: Get next canonical branch ID (atomic counter increment on parent)
                const branchInfo = await getNextCanonicalBranch(parentChapterId, storyId, session);

                const chapterSlug = await buildUniqueSlug({
                    storyId,
                    baseSlug,
                    session,
                });

                // STEP 4: Create canonical chapter
                const [createdChapter] = await Chapter.create([{
                    story: storyId,
                    author: user._id,
                    title: safeTitle,
                    slug: chapterSlug,
                    content: safeContent,
                    chapterNumber: branchInfo.chapterNumber,
                    baseChapterNumber: branchInfo.baseChapterNumber,
                    branchId: branchInfo.branchId,
                    parentChapter: parentChapterId,
                    branchType: 'canonical',
                    branchOwner: story.author,
                }], { session });

                // STEP 5: Update parent chapter stats (if exists)
                if (parentChapterId) {
                    await Chapter.findByIdAndUpdate(
                        parentChapterId,
                        {
                            $inc: { 'stats.continuations': 1 },
                            $set: { isLocked: true }
                        },
                        { session }
                    );
                }

                // STEP 6: Update story stats
                await Story.findByIdAndUpdate(
                    storyId,
                    { $inc: { 'stats.totalChapters': 1, 'stats.totalBranches': 1 } },
                    { session }
                );

                return createdChapter;
            });

            const populatedChapter = await Chapter.findById(chapter._id)
                .populate('author', 'username displayName avatar')
                .lean();

            revalidateChapter({ storyId, storySlug: story.slug, chapterSlug: (populatedChapter as any)?.slug });

            return NextResponse.json(
                {
                    chapter: populatedChapter,
                    message: 'Chapter added to canonical story'
                },
                { status: 201 }
            );
        }

        // For non-authors: existing merge request or fan-fiction logic
        // If submitting for merge (pending approval)
        if (submitForMerge) {
            const { slugify } = await import('@/lib/utils/slugify');

            // Prevent duplicate pending merge requests for the same parent by the same user
            const existingRequest = await MergeRequest.findOne({
                story: storyId,
                targetParent: parentChapterId,
                submitter: user._id,
                status: 'pending',
            }).lean();

            if (existingRequest) {
                return NextResponse.json(
                    { error: 'You already have a pending submission for this chapter. Please wait for review.' },
                    { status: 400 }
                );
            }

            await ensureUniqueTitleUnderParent({
                storyId,
                parentChapterId,
                title: safeTitle,
            });

            // Create chapter as pending with temporary values
            const pendingBaseSlug = `${slugify(safeTitle)}-pending`;
            const pendingSlug = await buildUniqueSlug({
                storyId,
                baseSlug: pendingBaseSlug,
            });

            const chapter = await Chapter.create({
                story: storyId,
                author: user._id,
                title: safeTitle,
                slug: pendingSlug, // Temporary slug, unique within story
                content: safeContent,
                chapterNumber: `${baseChapterNumber}-pending`, // Temporary number
                baseChapterNumber,
                branchId: `${parentChapter.branchId}-pending-${Date.now()}`, // Temporary ID
                parentChapter: parentChapterId,
                branchType: 'pending',
                branchOwner: parentChapter.branchOwner, // Parent's owner will review
            });

            // Create merge request
            const mergeRequest = await MergeRequest.create({
                story: storyId,
                chapter: chapter._id,
                targetParent: parentChapterId,
                submitter: user._id,
                status: 'pending',
            });

            const populatedChapter = await Chapter.findById(chapter._id)
                .populate('author', 'username displayName avatar')
                .lean();

            revalidateChapter({ storyId, storySlug: story.slug, chapterSlug: (populatedChapter as any)?.slug });

            return NextResponse.json(
                {
                    chapter: populatedChapter,
                    mergeRequest,
                    message: 'Chapter submitted for review',
                },
                { status: 201 }
            );
        }

        // Self-publish as fan-fiction immediately
        const { slugify } = await import('@/lib/utils/slugify');
        const baseSlug = `${story.slug || 'story'}-${slugify(safeTitle)}`;

        const chapter = await runInTransaction(async (session) => {
            // STEP 1: Validate branch consistency (MUST be first step in transaction)
            const parentChapter = await Chapter.findById(parentChapterId).session(session);
            if (!parentChapter) {
                throw new HttpError(404, 'Parent chapter not found');
            }
            if (parentChapter.isArchived || await hasArchivedAncestor(parentChapter._id, session)) {
                throw new HttpError(409, 'Parent chapter is archived');
            }

            const baseChapterNumber = (parentChapter.baseChapterNumber || (parseInt(parentChapter.chapterNumber) || 0)) + 1;

            const { validateBranchConsistency } = await import('@/lib/utils/branching');
            const isValid = await validateBranchConsistency(storyId, baseChapterNumber, 'fanfiction');

            if (!isValid) {
                throw new Error('Branch consistency validation failed');
            }

            await ensureUniqueTitleUnderParent({
                storyId,
                parentChapterId,
                title: safeTitle,
                session,
            });

            // STEP 2: Get next fan-fiction branch ID (atomic counter increment on parent)
            const branchInfo = await getNextFanfictionBranch(parentChapterId, storyId, session);

            const chapterSlug = await buildUniqueSlug({
                storyId,
                baseSlug,
                session,
            });

            // STEP 3: Create fan-fiction chapter
            const [createdChapter] = await Chapter.create([{
                story: storyId,
                author: user._id,
                title: safeTitle,
                slug: chapterSlug,
                content: safeContent,
                chapterNumber: branchInfo.chapterNumber,
                baseChapterNumber: branchInfo.baseChapterNumber,
                branchId: branchInfo.branchId,
                parentChapter: parentChapterId,
                branchType: 'fanfiction',
                branchOwner: user._id,
            }], { session });

            // STEP 4: Update parent chapter stats
            await Chapter.findByIdAndUpdate(
                parentChapterId,
                {
                    $inc: { 'stats.continuations': 1 },
                    $set: { isLocked: true }
                },
                { session }
            );

            // STEP 5: Update story stats
            await Story.findByIdAndUpdate(
                storyId,
                {
                    $inc: {
                        'stats.totalChapters': 1,
                        'stats.totalBranches': 1
                    }
                },
                { session }
            );

            return createdChapter;
        });

        const populatedChapter = await Chapter.findById(chapter._id)
            .populate('author', 'username displayName avatar')
            .lean();

        revalidateChapter({ storyId, storySlug: story.slug, chapterSlug: (populatedChapter as any)?.slug });

        return NextResponse.json(
            { chapter: populatedChapter },
            { status: 201 }
        );
    } catch (error: any) {
        console.error('Create chapter error:', error);
        // Guards throw HttpError with the status they mean, so there is nothing
        // left to reverse-engineer from error messages here.
        return handleApiError(error, 'Failed to create chapter');
    }
}

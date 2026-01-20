// File: app/api/chapters/route.ts
// Purpose: Handles creating new chapters, including validation, merge requests, and fan‑fiction branching.
// Working: Validates input, checks permissions, creates Chapter 1 or subsequent chapters, optionally creates merge requests, and updates story stats.
// Used by: Frontend chapter creation forms and APIs for submitting new chapters.

import { NextRequest, NextResponse } from 'next/server';
import connectDB from '@/lib/mongodb';
import Chapter from '@/lib/models/Chapter';
import Story from '@/lib/models/Story';
import MergeRequest from '@/lib/models/MergeRequest';
import { getAuthUser } from '@/lib/middleware/auth';
import { getNextCanonicalBranch, getNextFanfictionBranch, promoteLineageToCanonical } from '@/lib/utils/branching';

export async function POST(request: NextRequest) {
    try {
        await connectDB();

        const user = await getAuthUser(request);
        if (!user) {
            return NextResponse.json(
                { error: 'Authentication required' },
                { status: 401 }
            );
        }

        const body = await request.json();
        const { storyId, parentChapterId, title, content, submitForMerge } = body;

        // Validation
        if (!storyId || !title || !content) {
            return NextResponse.json(
                { error: 'Story ID, title, and content are required' },
                { status: 400 }
            );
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

            // Check if Chapter 1 already exists
            const existingChapter1 = await Chapter.findOne({
                story: storyId,
                branchId: '1',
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
            const chapterSlug = `${story.slug ? story.slug : 'story'}-${slugify(title)}`;

            const chapter = await Chapter.create({
                story: storyId,
                author: user._id,
                title,
                slug: chapterSlug,
                content,
                chapterNumber: '1', // String format
                baseChapterNumber: 1, // Sequential number
                branchId: '1',
                parentChapter: null,
                branchType: 'canonical',
                branchOwner: user._id,
            });

            // Update story stats atomically to prevent race conditions
            await Story.findByIdAndUpdate(storyId, {
                $inc: { 'stats.totalChapters': 1 },
                $set: { status: 'published' }
            });

            const populatedChapter = await Chapter.findById(chapter._id)
                .populate('author', 'username displayName avatar')
                .lean();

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

        const baseChapterNumber = (parentChapter.baseChapterNumber || (parseInt(parentChapter.chapterNumber) || 0)) + 1;

        // CHECK: Is user the story author?
        const isStoryAuthor = story.author.toString() === user._id.toString();

        // VALIDATION: Prevent merge requests from fan-fiction branches
        // Fan-fiction branches are independent timelines and cannot submit to canon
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
            let chapterSlug = `${story.slug || 'story'}-${slugify(title)}`;

            // Basic collision avoidance
            const existingSlug = await Chapter.findOne({ slug: chapterSlug });
            if (existingSlug) {
                chapterSlug = `${chapterSlug}-${Date.now()}`;
            }

            // AUTO-PROMOTION: If extending a non-canonical chapter, promote the lineage
            // This ensures we don't have canonical chapters floating on non-canonical parents
            // Authorship credit is preserved; only branchOwner transfers to story author
            if (parentChapterId) {
                await promoteLineageToCanonical(parentChapterId, user._id, storyId);
            }

            // Retry loop to handle race conditions in ID generation
            const MAX_RETRIES = 3;
            let retries = 0;
            let chapter = null;

            while (retries < MAX_RETRIES && !chapter) {
                try {
                    // Get next canonical branch ID (supports branching: 3.1, 3.2, etc.)
                    const branchInfo = await getNextCanonicalBranch(parentChapterId, storyId);

                    // Create canonical chapter (extends main story line)
                    chapter = await Chapter.create({
                        story: storyId,
                        author: user._id,
                        title,
                        slug: chapterSlug,
                        content,
                        chapterNumber: branchInfo.chapterNumber,
                        baseChapterNumber: branchInfo.baseChapterNumber,
                        branchId: branchInfo.branchId,
                        parentChapter: parentChapterId,
                        branchType: 'canonical', // Main story line
                        branchOwner: story.author, // Story author owns canonical branch
                    });
                } catch (error: any) {
                    // MongoDB duplicate key error (race condition)
                    if (error.code === 11000 && retries < MAX_RETRIES - 1) {
                        retries++;
                        continue;
                    }
                    throw error;
                }
            }

            if (!chapter) {
                return NextResponse.json(
                    { error: 'Failed to create chapter after retries' },
                    { status: 500 }
                );
            }

            // Update parent chapter atomically (lock + increment continuations)
            await Chapter.findByIdAndUpdate(parentChapterId, {
                $inc: { 'stats.continuations': 1 },
                $set: { isLocked: true }
            });

            // Update story stats atomically
            await Story.findByIdAndUpdate(storyId, {
                $inc: { 'stats.totalChapters': 1 }
            });

            const populatedChapter = await Chapter.findById(chapter._id)
                .populate('author', 'username displayName avatar')
                .lean();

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

            // Create chapter as pending with temporary values
            const chapter = await Chapter.create({
                story: storyId,
                author: user._id,
                title,
                slug: slugify(title) + '-pending-' + Date.now(), // Temporary slug
                content,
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
        let chapterSlug = `${story.slug || 'story'}-${slugify(title)}`;

        // Basic collision avoidance
        const existingSlug = await Chapter.findOne({ slug: chapterSlug });
        if (existingSlug) {
            chapterSlug = `${chapterSlug}-${Date.now()}`;
        }

        // Retry loop to handle race conditions in ID generation
        const MAX_RETRIES = 3;
        let retries = 0;
        let chapter = null;

        while (retries < MAX_RETRIES && !chapter) {
            try {
                const branchInfo = await getNextFanfictionBranch(parentChapterId, storyId);

                chapter = await Chapter.create({
                    story: storyId,
                    author: user._id,
                    title,
                    slug: chapterSlug,
                    content,
                    chapterNumber: branchInfo.chapterNumber, // e.g., "3.A"
                    baseChapterNumber: branchInfo.baseChapterNumber, // e.g., 3
                    branchId: branchInfo.branchId, // e.g., "3.A"
                    parentChapter: parentChapterId,
                    branchType: 'fanfiction', // User-created fan-fiction branch
                    branchOwner: user._id, // User owns their fan-fiction branch
                });
            } catch (error: any) {
                // MongoDB duplicate key error (race condition)
                if (error.code === 11000 && retries < MAX_RETRIES - 1) {
                    retries++;
                    continue;
                }
                throw error;
            }
        }

        if (!chapter) {
            return NextResponse.json(
                { error: 'Failed to create chapter after retries' },
                { status: 500 }
            );
        }

        // Update parent chapter atomically (lock + increment continuations)
        await Chapter.findByIdAndUpdate(parentChapterId, {
            $inc: { 'stats.continuations': 1 },
            $set: { isLocked: true }
        });

        // Update story stats atomically
        await Story.findByIdAndUpdate(storyId, {
            $inc: {
                'stats.totalChapters': 1,
                'stats.totalBranches': 1
            }
        });

        const populatedChapter = await Chapter.findById(chapter._id)
            .populate('author', 'username displayName avatar')
            .lean();

        return NextResponse.json(
            { chapter: populatedChapter },
            { status: 201 }
        );
    } catch (error: any) {
        console.error('Create chapter error:', error);
        return NextResponse.json(
            {
                error: 'Failed to create chapter',
                details: error.message,
                stack: error.stack
            },
            { status: 500 }
        );
    }
}

import { NextRequest, NextResponse } from 'next/server';
import { revalidatePath } from 'next/cache';
import mongoose from 'mongoose';
import connectDB from '@/lib/mongodb';
import MergeRequest from '@/lib/models/MergeRequest';
import Chapter from '@/lib/models/Chapter';
import { getAuthUser } from '@/lib/middleware/auth';

export async function POST(
    request: NextRequest,
    context: { params: Promise<{ id: string }> }
) {
    try {
        await connectDB();
        const { id } = await context.params;

        const user = await getAuthUser(request);
        if (!user) {
            return NextResponse.json(
                { error: 'Authentication required' },
                { status: 401 }
            );
        }

        const mergeRequest = await MergeRequest.findById(id);

        if (!mergeRequest) {
            return NextResponse.json(
                { error: 'Merge request not found' },
                { status: 404 }
            );
        }

        if (mergeRequest.status !== 'pending') {
            return NextResponse.json(
                { error: 'Merge request already processed' },
                { status: 400 }
            );
        }

        const chapter = await Chapter.findById(mergeRequest.chapter);
        const parentChapter = await Chapter.findById(mergeRequest.targetParent);

        if (!chapter || !parentChapter) {
            return NextResponse.json(
                { error: 'Chapter not found' },
                { status: 404 }
            );
        }

        // Check if user is the branch owner
        if (parentChapter.branchOwner.toString() !== user._id.toString()) {
            // Debug check for self-own? No, user must be owner.
            return NextResponse.json(
                { error: 'Only the branch owner can accept merge requests' },
                { status: 403 }
            );
        }

        // Get next canonical branch info
        const { getNextCanonicalBranch } = await import('@/lib/utils/branching');
        const branchInfo = await getNextCanonicalBranch(mergeRequest.targetParent as mongoose.Types.ObjectId, chapter.story);

        // Update chapter to canonical
        chapter.chapterNumber = branchInfo.chapterNumber; // e.g., "3" or "3.1"
        chapter.baseChapterNumber = branchInfo.baseChapterNumber; // e.g., 3
        chapter.branchId = branchInfo.branchId; // e.g., "3" or "3.1"
        chapter.branchType = 'canonical';
        // CRITICAL: Branch owner remains the parent's owner, NOT the contributor
        chapter.branchOwner = parentChapter.branchOwner;

        // Update slug to be permanent
        const { slugify } = await import('@/lib/utils/slugify');
        const story = await (await import('@/lib/models/Story')).default.findById(chapter.story);
        chapter.slug = `${story?.slug || 'story'}-${slugify(chapter.title)}`;

        await chapter.save();

        // Lock parent chapter if not already locked
        // Lock parent chapter if not already locked
        if (!parentChapter.isLocked) {
            parentChapter.isLocked = true;
            // Backfill legacy data if needed
            if (parentChapter.baseChapterNumber === undefined) {
                parentChapter.baseChapterNumber = parseInt(parentChapter.chapterNumber) || 0;
            }
            await parentChapter.save();
        }

        // Update parent's continuation count
        // Update parent's continuation count
        parentChapter.stats.continuations += 1;
        if (parentChapter.baseChapterNumber === undefined) {
            parentChapter.baseChapterNumber = parseInt(parentChapter.chapterNumber) || 0;
        }
        await parentChapter.save();

        // Update merge request
        await MergeRequest.findByIdAndUpdate(id, {
            status: 'accepted',
            decidedAt: new Date()
        });

        // Update story stats
        await (await import('@/lib/models/Story')).default.findByIdAndUpdate(chapter.story, {
            $inc: { 'stats.totalBranches': 1 },
        });

        revalidatePath('/dashboard/merge-requests');

        const updatedChapter = await Chapter.findById(chapter._id)
            .populate('author', 'username displayName avatar')
            .lean();

        return NextResponse.json({
            message: 'Merge request accepted',
            chapter: updatedChapter,
            mergeRequest,
        });
    } catch (error: any) {
        console.error('Accept merge request error:', error);
        return NextResponse.json(
            { error: 'Failed to accept merge request' },
            { status: 500 }
        );
    }
}

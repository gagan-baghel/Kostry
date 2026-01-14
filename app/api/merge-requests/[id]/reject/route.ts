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

        let reviewNotes = '';

        try {
            const body = await request.json();
            reviewNotes = body.reviewNotes;
        } catch (e) {
            // Body is optional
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
            return NextResponse.json(
                { error: 'Only the branch owner can reject merge requests' },
                { status: 403 }
            );
        }

        // Get next fan-fiction branch info
        const { getNextFanfictionBranch } = await import('@/lib/utils/branching');
        const branchInfo = await getNextFanfictionBranch(mergeRequest.targetParent as mongoose.Types.ObjectId, chapter.story);

        // Update chapter to rejected with metadata
        chapter.chapterNumber = branchInfo.chapterNumber; // e.g., "3.A"
        chapter.baseChapterNumber = branchInfo.baseChapterNumber; // e.g., 3
        chapter.branchId = branchInfo.branchId; // e.g., "3.A"
        chapter.branchType = 'rejected';
        chapter.rejectionMetadata = {
            rejectedAt: new Date(),
            rejectedBy: user._id,
            reason: reviewNotes || 'Merge request rejected by story author',
        };
        // CRITICAL: Contributor becomes owner of their rejected branch
        chapter.branchOwner = chapter.author;

        // Update slug to be permanent
        const { slugify } = await import('@/lib/utils/slugify');
        const story = await (await import('@/lib/models/Story')).default.findById(chapter.story);
        chapter.slug = `${story?.slug || 'story'}-${slugify(chapter.title)}`;

        await chapter.save();

        // Lock parent chapter if not already locked
        // Lock parent chapter if not already locked
        if (!parentChapter.isLocked) {
            parentChapter.isLocked = true;
            if (parentChapter.baseChapterNumber === undefined) {
                parentChapter.baseChapterNumber = parseInt(parentChapter.chapterNumber) || 0;
            }
            await parentChapter.save();
        }

        // Update parent's continuation count
        parentChapter.stats.continuations += 1;
        if (parentChapter.baseChapterNumber === undefined) {
            parentChapter.baseChapterNumber = parseInt(parentChapter.chapterNumber) || 0;
        }
        await parentChapter.save();

        // Update merge request
        await MergeRequest.findByIdAndUpdate(id, {
            status: 'rejected',
            reviewNotes,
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
            message: 'Merge request rejected - chapter published as fan-fiction',
            chapter: updatedChapter,
            mergeRequest,
        });
    } catch (error: any) {
        console.error('Reject merge request error:', error);
        return NextResponse.json(
            { error: 'Failed to reject merge request' },
            { status: 500 }
        );
    }
}

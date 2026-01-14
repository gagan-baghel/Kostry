import Chapter from '@/lib/models/Chapter';
import mongoose from 'mongoose';

/**
 * Calculate the next chapter number and branch ID according to Kostry rules
 * 
 * Rules:
 * - First canonical child from parent "2.1" becomes "3" (continuing the timeline)
 * - Second canonical child from same parent becomes "3.1"
 * - Third becomes "3.2", etc.
 * - Fan-fiction follows same base number but with letters: "3.A", "3.B", etc.
 */

export interface BranchInfo {
    chapterNumber: string;  // e.g., "3", "3.1", "3.A"
    branchId: string;       // e.g., "3", "3.1", "3.A"
    baseChapterNumber: number; // e.g., 3
}

/**
 * Get the next canonical branch info for a chapter extending from a parent
 */
export async function getNextCanonicalBranch(
    parentChapterId: mongoose.Types.ObjectId,
    storyId: mongoose.Types.ObjectId
): Promise<BranchInfo> {
    const parentChapter = await Chapter.findById(parentChapterId);

    if (!parentChapter) {
        throw new Error('Parent chapter not found');
    }

    const baseChapterNumber = (parentChapter.baseChapterNumber || (parseInt(parentChapter.chapterNumber) || 0)) + 1;

    // Extract identifier suffix from parent (e.g., "2.A" -> ".A", "2.1" -> ".1")
    // This ensures we stay in the same "timeline" or "universe"
    const parentNumStr = parentChapter.chapterNumber.toString();
    const firstDotIndex = parentNumStr.indexOf('.');
    const suffix = firstDotIndex !== -1 ? parentNumStr.substring(firstDotIndex) : '';

    // Find all canonical children of this parent
    const canonicalChildren = await Chapter.find({
        parentChapter: parentChapterId,
        branchType: 'canonical',
    });

    // First canonical child continues the timeline (inherits suffix)
    // Subsequent children branch off (add .1, .2, etc.)
    if (canonicalChildren.length === 0) {
        return {
            chapterNumber: `${baseChapterNumber}${suffix}`,
            branchId: `${baseChapterNumber}${suffix}`,
            baseChapterNumber,
        };
    } else {
        const decimalIndex = canonicalChildren.length;
        // If we stick to the rule "canonical branches are 2.1, 2.2", 
        // then subsequent children of "2" are "3" (main), "3.1", "3.2".
        // If parent was "2.A", children are "3.A", "3.A.1", "3.A.2".
        return {
            chapterNumber: `${baseChapterNumber}${suffix}.${decimalIndex}`,
            branchId: `${baseChapterNumber}${suffix}.${decimalIndex}`,
            baseChapterNumber,
        };
    }
}

/**
 * Get the next fan-fiction branch info for a chapter extending from a parent
 */
export async function getNextFanfictionBranch(
    parentChapterId: mongoose.Types.ObjectId,
    storyId: mongoose.Types.ObjectId
): Promise<BranchInfo> {
    const parentChapter = await Chapter.findById(parentChapterId);

    if (!parentChapter) {
        throw new Error('Parent chapter not found');
    }

    const baseChapterNumber = (parentChapter.baseChapterNumber || (parseInt(parentChapter.chapterNumber) || 0)) + 1;

    // Extract identifier suffix from parent
    const parentNumStr = parentChapter.chapterNumber.toString();
    const firstDotIndex = parentNumStr.indexOf('.');
    const suffix = firstDotIndex !== -1 ? parentNumStr.substring(firstDotIndex) : '';

    // Find all fan-fiction children of this parent
    const fanfictionChildren = await Chapter.find({
        parentChapter: parentChapterId,
        branchType: 'fanfiction',
    });

    // Fan-fiction uses letters: "3.A", "3.B", "3.C", etc.
    const letterIndex = fanfictionChildren.length;
    const letter = String.fromCharCode(65 + letterIndex); // A, B, C, ...

    // e.g. Parent "2" -> "3.A"
    // Parent "2.A" -> "3.A.A"
    return {
        chapterNumber: `${baseChapterNumber}${suffix}.${letter}`,
        branchId: `${baseChapterNumber}${suffix}.${letter}`,
        baseChapterNumber,
    };
}

/**
 * Validate that a chapter can be created (sequential progression)
 */
export async function validateChapterSequence(
    parentChapterId: mongoose.Types.ObjectId | null,
    storyId: mongoose.Types.ObjectId
): Promise<boolean> {
    // Chapter 1 has no parent
    if (!parentChapterId) {
        const existingChapter1 = await Chapter.findOne({
            story: storyId,
            baseChapterNumber: 1,
        });
        return !existingChapter1; // Can create if Chapter 1 doesn't exist
    }

    // For other chapters, parent must exist
    const parentChapter = await Chapter.findById(parentChapterId);
    return !!parentChapter;
}

/**
 * Check if a user can accept/reject merge requests for a branch
 */
export async function canManageBranch(
    userId: mongoose.Types.ObjectId,
    parentChapterId: mongoose.Types.ObjectId
): Promise<boolean> {
    const parentChapter = await Chapter.findById(parentChapterId);

    if (!parentChapter) {
        return false;
    }

    return parentChapter.branchOwner.toString() === userId.toString();
}

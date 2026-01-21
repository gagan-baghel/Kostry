import Chapter, { IChapter } from '@/lib/models/Chapter';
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
 * Uses atomic counter on parent chapter to prevent race conditions
 */
export async function getNextCanonicalBranch(
    parentChapterId: mongoose.Types.ObjectId,
    _storyId: mongoose.Types.ObjectId,
    session?: mongoose.ClientSession
): Promise<BranchInfo> {
    const parentChapter = await Chapter.findById(parentChapterId).session(session || null);

    if (!parentChapter) {
        throw new Error('Parent chapter not found');
    }

    const baseChapterNumber = (parentChapter.baseChapterNumber || (parseInt(parentChapter.chapterNumber) || 0)) + 1;

    // Extract identifier suffix from parent (e.g., "2.A" -> ".A", "2.1" -> ".1")
    // This ensures we stay in the same "timeline" or "universe"
    const parentNumStr = parentChapter.chapterNumber.toString();
    const firstDotIndex = parentNumStr.indexOf('.');
    const suffix = firstDotIndex !== -1 ? parentNumStr.substring(firstDotIndex) : '';

    // Atomically increment the parent's canonical branch counter
    // This returns the NEW counter value after increment
    // CRITICAL: Pass session to ensure atomic operation is within transaction
    const updatedParent = await Chapter.findByIdAndUpdate(
        parentChapterId,
        { $inc: { canonicalBranchCounter: 1 } },
        { new: true, session } // Pass session for transaction support
    );

    if (!updatedParent) {
        throw new Error('Failed to increment canonical branch counter');
    }

    const branchIndex = updatedParent.canonicalBranchCounter;

    // First canonical child continues the timeline (inherits suffix)
    // Subsequent children branch off (add .1, .2, etc.)
    if (branchIndex === 1) {
        return {
            chapterNumber: `${baseChapterNumber}${suffix}`,
            branchId: `${baseChapterNumber}${suffix}`,
            baseChapterNumber,
        };
    } else {
        const decimalIndex = branchIndex - 1; // 0-indexed for display (2nd child is .1)
        return {
            chapterNumber: `${baseChapterNumber}${suffix}.${decimalIndex}`,
            branchId: `${baseChapterNumber}${suffix}.${decimalIndex}`,
            baseChapterNumber,
        };
    }
}

/**
 * Get the next fan-fiction branch info for a chapter extending from a parent
 * Uses atomic counter on parent chapter to prevent race conditions
 */
export async function getNextFanfictionBranch(
    parentChapterId: mongoose.Types.ObjectId,
    _storyId: mongoose.Types.ObjectId,
    session?: mongoose.ClientSession
): Promise<BranchInfo> {
    const parentChapter = await Chapter.findById(parentChapterId).session(session || null);

    if (!parentChapter) {
        throw new Error('Parent chapter not found');
    }

    const baseChapterNumber = (parentChapter.baseChapterNumber || (parseInt(parentChapter.chapterNumber) || 0)) + 1;

    // Extract identifier suffix from parent
    const parentNumStr = parentChapter.chapterNumber.toString();
    const firstDotIndex = parentNumStr.indexOf('.');
    const suffix = firstDotIndex !== -1 ? parentNumStr.substring(firstDotIndex) : '';

    // Atomically increment the parent's fan-fiction branch counter
    // This returns the NEW counter value after increment
    // CRITICAL: Pass session to ensure atomic operation is within transaction
    const updatedParent = await Chapter.findByIdAndUpdate(
        parentChapterId,
        { $inc: { fanfictionBranchCounter: 1 } },
        { new: true, session } // Pass session for transaction support
    );

    if (!updatedParent) {
        throw new Error('Failed to increment fan-fiction branch counter');
    }

    const letterIndex = updatedParent.fanfictionBranchCounter - 1; // 0-indexed for letter conversion
    const letter = toBase26(letterIndex);
    const branchId = `${baseChapterNumber}${suffix}.${letter}`;
    const chapterNumber = branchId;

    return {
        chapterNumber,
        branchId,
        baseChapterNumber,
    };
}

/**
 * Convert number to Excel-style column name (0 -> A, 25 -> Z, 26 -> AA)
 */
function toBase26(n: number): string {
    let result = '';
    while (n >= 0) {
        result = String.fromCharCode(65 + (n % 26)) + result;
        n = Math.floor(n / 26) - 1;
    }
    return result;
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
 * Validate branch consistency to prevent canonical numbering drift
 * MUST be called inside a transaction as the first step after START TRANSACTION
 * 
 * Validates:
 * - No gaps in canonical numbering for the story
 * - baseChapterNumber progression is sequential
 * - No conflicts with existing chapters
 */
export async function validateBranchConsistency(
    storyId: mongoose.Types.ObjectId,
    baseChapterNumber: number,
    branchType: 'canonical' | 'fanfiction'
): Promise<boolean> {
    // For canonical branches, ensure no gaps in numbering
    if (branchType === 'canonical') {
        // Check if the previous baseChapterNumber exists
        if (baseChapterNumber > 1) {
            const previousChapter = await Chapter.findOne({
                story: storyId,
                baseChapterNumber: baseChapterNumber - 1,
                branchType: 'canonical',
            });

            if (!previousChapter) {
                // Gap detected in canonical numbering
                return false;
            }
        }
    }

    // The unique index on (story, branchId) will catch actual duplicate branchIds
    // Multiple chapters can have the same baseChapterNumber (branches from same parent)
    return true;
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

/**
 * Recursively promote a lineage of non-canonical chapters to canonical.
 * 
 * This ensures that if a story author decides to extend a fan-fiction branch,
 * the path leading to it becomes part of the official story.
 * 
 * CRITICAL AUTHORSHIP PRESERVATION POLICY:
 * - The `author` field is NEVER modified during promotion
 * - Original contributor credit is permanently preserved
 * - Only `branchType` (→ canonical) and `branchOwner` (→ story author) are changed
 * - This ensures contributors receive permanent credit while story author gains canonical control
 * 
 * PATH-ONLY PROMOTION:
 * - Only the direct ancestor lineage is promoted (parent → grandparent → root)
 * - Sibling branches, cousin branches, and parallel fan-fiction remain unchanged
 * - No subtree-wide promotion occurs
 * 
 * NON-BLOCKING NOTIFICATIONS:
 * - All promoted contributors receive a system notification
 * - Notifications are fire-and-forget (promotion never fails due to notification errors)
 * - Contributors are informed of canon adoption and authorship preservation
 * 
 * @param startChapterId - The parent chapter being extended (start of lineage to promote)
 * @param newOwnerId - The story author's ID (new branch owner for canonical control)
 * @param storyId - The story ID (for notification context)
 * @param session - Optional MongoDB session for transaction support
 */
export async function promoteLineageToCanonical(
    startChapterId: mongoose.Types.ObjectId,
    newOwnerId: mongoose.Types.ObjectId,
    storyId: mongoose.Types.ObjectId,
    session?: mongoose.ClientSession
): Promise<void> {
    let currentId: mongoose.Types.ObjectId | null = startChapterId;
    const promotedAuthors = new Set<string>(); // Track unique authors for notifications
    const promotedChapters: Array<{ id: mongoose.Types.ObjectId; title: string; author: mongoose.Types.ObjectId }> = [];

    // Phase 1: Promote the lineage
    while (currentId) {
        const chapter: IChapter | null = await Chapter.findById(currentId).session(session || null);

        if (!chapter) break;

        // If we hit a canonical chapter, the rest of the chain up is safe.
        if (chapter.branchType === 'canonical') {
            break;
        }

        // If it's fanfiction, independent, or pending, promote it
        if (['fanfiction', 'independent', 'pending'].includes(chapter.branchType)) {
            // CRITICAL: The `author` field is NEVER changed - authorship credit is preserved
            // Only branchType and branchOwner are modified
            chapter.branchType = 'canonical';
            chapter.branchOwner = newOwnerId;
            await chapter.save({ session }); // Pass session for transaction support

            // Track this author for notification (if not the story author themselves)
            if (chapter.author.toString() !== newOwnerId.toString()) {
                promotedAuthors.add(chapter.author.toString());
                promotedChapters.push({
                    id: chapter._id,
                    title: chapter.title,
                    author: chapter.author,
                });
            }
        }

        // Move to parent
        currentId = chapter.parentChapter;
    }

    // Phase 2: Send non-blocking notifications to promoted contributors
    if (promotedAuthors.size > 0) {
        try {
            const Notification = (await import('@/lib/models/Notification')).default;
            const Story = (await import('@/lib/models/Story')).default;

            // Get story details for notification context
            const story = await Story.findById(storyId).select('title slug').lean();

            // Create notifications for each unique author
            const notifications = Array.from(promotedAuthors).map(authorId => {
                // Find chapters by this author
                const authorChapters = promotedChapters.filter(
                    ch => ch.author.toString() === authorId
                );

                const chapterTitles = authorChapters.map(ch => `"${ch.title}"`).join(', ');
                const chapterCount = authorChapters.length;
                const chapterWord = chapterCount === 1 ? 'chapter' : 'chapters';

                return {
                    user: new mongoose.Types.ObjectId(authorId),
                    type: 'chapter_promoted' as const,
                    title: '🎉 Your Chapter Has Been Adopted Into Canon!',
                    message: `The story author has extended your ${chapterWord} (${chapterTitles}) in "${story?.title || 'a story'}", promoting it to official canon. Your authorship credit is permanently preserved, and future extensions of this branch will be reviewed by the story author.`,
                    read: false,
                    metadata: {
                        storyId,
                        promotedBy: newOwnerId,
                        chapterId: authorChapters[0]?.id, // First chapter for linking
                    },
                };
            });

            // Fire-and-forget: Create notifications without blocking promotion
            await Notification.insertMany(notifications).catch(err => {
                console.error('Failed to create promotion notifications (non-blocking):', err);
                // Intentionally swallow error - promotion should never fail due to notifications
            });
        } catch (error) {
            console.error('Error in notification system (non-blocking):', error);
            // Intentionally swallow error - promotion should never fail due to notifications
        }
    }
}

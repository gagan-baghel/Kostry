import Chapter, { IChapter } from '@/lib/models/Chapter';
import mongoose from 'mongoose';

/**
 * Chapter numbering, in one place.
 *
 * A chapter's number is its address in the tree. It is derived from the parent
 * and a per-parent counter, never chosen by the caller:
 * - Children of "1" are episode 2. The first canonical child is "2", the next
 *   ones "2.1", "2.2", ...
 * - A child keeps its parent's suffix, so it stays in the same timeline: the
 *   first canonical child of "2.1" is "3.1", the second "3.1.1".
 * - Fan-fiction children use letters instead: "2.A", "2.B", "3.1.A".
 *
 * The number is fixed once assigned. Promoting a chapter to canon changes its
 * branchType, not its address, so links and descendants' numbers stay valid.
 *
 * The number is a display label, not a key: different parents can produce the
 * same label (the 2nd canonical child of "2" and the 1st of "2.1" are both
 * "3.1"). `branchId` is the unique key — parent id + kind + counter, so it is
 * unique by construction. Chapters created before this keep their old
 * label-shaped branchIds; the new shape contains a 24-hex id, so the two can
 * never collide.
 */

export interface BranchLabel {
    chapterNumber: string; // e.g., "3", "3.1", "3.A"
    baseChapterNumber: number; // e.g., 3
}

export interface BranchInfo extends BranchLabel {
    branchId: string; // e.g., "<parentId>:c2", "<parentId>:f1"
}

/** Unique key of the `index`-th (1-based) child of a given kind under `parentId`. */
export function childBranchId(parentId: unknown, kind: 'canonical' | 'fanfiction', index: number): string {
    return `${String(parentId)}:${kind === 'canonical' ? 'c' : 'f'}${index}`;
}

type NumberedParent = Pick<IChapter, 'chapterNumber' | 'baseChapterNumber'>;

/** The episode number a child of `parent` gets. */
export function childBaseNumber(parent: NumberedParent): number {
    return (parent.baseChapterNumber || parseInt(parent.chapterNumber, 10) || 0) + 1;
}

/** The timeline suffix children inherit: "2.A" -> ".A", "2" -> "". */
function timelineSuffix(parent: NumberedParent): string {
    const number = String(parent.chapterNumber);
    const dot = number.indexOf('.');
    return dot === -1 ? '' : number.substring(dot);
}

/** Label of the `index`-th (1-based) canonical child of `parent`. */
export function canonicalBranchNumber(parent: NumberedParent, index: number): BranchLabel {
    const base = childBaseNumber(parent);
    const number = index === 1 ? `${base}${timelineSuffix(parent)}` : `${base}${timelineSuffix(parent)}.${index - 1}`;
    return { chapterNumber: number, baseChapterNumber: base };
}

/** Label of the `index`-th (1-based) fan-fiction child of `parent`. */
export function fanfictionBranchNumber(parent: NumberedParent, index: number): BranchLabel {
    const base = childBaseNumber(parent);
    const number = `${base}${timelineSuffix(parent)}.${toBase26(index - 1)}`;
    return { chapterNumber: number, baseChapterNumber: base };
}

async function claimCounter(
    parentChapterId: mongoose.Types.ObjectId,
    counter: 'canonicalBranchCounter' | 'fanfictionBranchCounter',
    session?: mongoose.ClientSession,
) {
    // Atomic increment, returning the parent with the new counter value. Inside
    // a transaction the session makes it part of that transaction.
    const parent = await Chapter.findByIdAndUpdate(
        parentChapterId,
        { $inc: { [counter]: 1 } },
        { returnDocument: 'after', session },
    );
    if (!parent) {
        throw new Error('Parent chapter not found');
    }
    return parent;
}

/** Claim the next canonical number under a parent. */
export async function getNextCanonicalBranch(
    parentChapterId: mongoose.Types.ObjectId,
    session?: mongoose.ClientSession,
): Promise<BranchInfo> {
    const parent = await claimCounter(parentChapterId, 'canonicalBranchCounter', session);
    const index = parent.canonicalBranchCounter;
    return { ...canonicalBranchNumber(parent, index), branchId: childBranchId(parent._id, 'canonical', index) };
}

/** Claim the next fan-fiction number under a parent. */
export async function getNextFanfictionBranch(
    parentChapterId: mongoose.Types.ObjectId,
    session?: mongoose.ClientSession,
): Promise<BranchInfo> {
    const parent = await claimCounter(parentChapterId, 'fanfictionBranchCounter', session);
    const index = parent.fanfictionBranchCounter;
    return { ...fanfictionBranchNumber(parent, index), branchId: childBranchId(parent._id, 'fanfiction', index) };
}

/**
 * Convert number to Excel-style column name (0 -> A, 25 -> Z, 26 -> AA)
 */
export function toBase26(n: number): string {
    let result = '';
    while (n >= 0) {
        result = String.fromCharCode(65 + (n % 26)) + result;
        n = Math.floor(n / 26) - 1;
    }
    return result;
}

export type PromotedChapter = {
    id: mongoose.Types.ObjectId;
    title: string;
    author: mongoose.Types.ObjectId;
};

/**
 * Promote a chapter and its non-canonical ancestors to canonical, stopping at
 * the first canonical one. Used when the story author extends or adopts a
 * fan-fiction path, so the route to it becomes part of the official story.
 *
 * Only `branchType` and `branchOwner` change. The author keeps the credit, and
 * the chapter keeps its number (see the note at the top of this file).
 * Siblings and cousins are left alone.
 *
 * Returns the promoted chapters written by someone other than the new owner, so
 * the caller can notify them AFTER the transaction commits. Notifying in here
 * would send them even when the transaction later aborts, and once per retry.
 */
export async function promoteLineageToCanonical(
    startChapterId: mongoose.Types.ObjectId,
    newOwnerId: mongoose.Types.ObjectId,
    session?: mongoose.ClientSession,
): Promise<PromotedChapter[]> {
    const promoted: PromotedChapter[] = [];
    let currentId: mongoose.Types.ObjectId | null = startChapterId;

    while (currentId) {
        const chapter: IChapter | null = await Chapter.findById(currentId).session(session || null);
        if (!chapter || chapter.branchType === 'canonical') break;

        chapter.branchType = 'canonical';
        chapter.branchOwner = newOwnerId;
        await chapter.save({ session });

        if (chapter.author.toString() !== newOwnerId.toString()) {
            promoted.push({ id: chapter._id, title: chapter.title, author: chapter.author });
        }
        currentId = chapter.parentChapter;
    }

    return promoted;
}

/** One notification per contributor whose chapters were adopted into canon. */
export function promotionNotifications(
    promoted: PromotedChapter[],
    params: {
        storyId: mongoose.Types.ObjectId | string;
        storyTitle?: string | null;
        promotedBy: mongoose.Types.ObjectId;
    },
) {
    const byAuthor = new Map<string, PromotedChapter[]>();
    for (const chapter of promoted) {
        const key = chapter.author.toString();
        byAuthor.set(key, [...(byAuthor.get(key) ?? []), chapter]);
    }

    return Array.from(byAuthor.entries()).map(([authorId, chapters]) => {
        const titles = chapters.map((c) => `"${c.title}"`).join(', ');
        const word = chapters.length === 1 ? 'chapter' : 'chapters';
        return {
            user: new mongoose.Types.ObjectId(authorId),
            type: 'chapter_promoted',
            title: '🎉 Your Chapter Has Been Adopted Into Canon!',
            message: `The story author adopted your ${word} (${titles}) in "${params.storyTitle || 'a story'}" into the official story. You keep full authorship credit; future continuations of this path are reviewed by the story author.`,
            metadata: {
                storyId: params.storyId,
                promotedBy: params.promotedBy,
                chapterId: chapters[0].id,
            },
        };
    });
}

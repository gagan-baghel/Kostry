/**
 * Chapter types for frontend usage
 * Derived from IChapter model but tailored for client-side consumption
 */

import { Author } from './user';

/** Branch types for chapters */
export type BranchType = 'canonical' | 'fanfiction' | 'pending';

/** Chapter statistics */
export interface ChapterStats {
    likes: number;
    reads: number;
    comments: number;
    continuations: number;
}

/** Parent chapter reference */
export interface ParentChapterRef {
    _id: string;
    title: string;
    slug: string;
    chapterNumber: string;
}

/** Full chapter data as returned from API */
export interface Chapter {
    _id: string;
    chapterNumber: string;
    title: string;
    slug: string;
    content: string;
    author: Author;
    branchType: BranchType;
    isArchived?: boolean;
    stats: ChapterStats;
    createdAt: string;
    parentChapter?: ParentChapterRef;
}

/** Chapter for navigation lists (without content) */
export interface ChapterSummary {
    _id: string;
    chapterNumber: string;
    title: string;
    slug: string;
    branchType: BranchType;
    isArchived?: boolean;
    stats: ChapterStats;
    createdAt: string;
    parentChapter?: ParentChapterRef;
}

/** Props for ChapterReader component */
export interface ChapterReaderProps {
    storyId: string;
    chapterId: string;
}

/** Chapter with children for tree views */
export interface ChapterNode extends ChapterSummary {
    children?: ChapterNode[];
}

/** A continuation listed under a chapter (no content). */
export interface BranchSummary {
    _id: string;
    title: string;
    slug: string;
    chapterNumber: string;
    branchType: BranchType;
    isArchived?: boolean;
    createdAt?: string;
    author: Author;
}

/** The chapter as the reader page renders it, from the public cache or /api/chapters/[id]. */
export interface ReaderChapter {
    _id: string;
    title: string;
    slug: string;
    content: string;
    chapterNumber: string;
    branchType: BranchType;
    isArchived?: boolean;
    createdAt: string;
    /** Server-formatted date, so client and server render the same text. */
    createdAtLabel?: string;
    author: Author;
    stats?: Partial<ChapterStats>;
    parentChapter?: ParentChapterRef | null;
    story?: { _id: string; title: string; slug: string; genre?: string; author?: Author | null };
    hasChildren?: boolean;
    isLiked?: boolean;
    isBookmarked?: boolean;
}

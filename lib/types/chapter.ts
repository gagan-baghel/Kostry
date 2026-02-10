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

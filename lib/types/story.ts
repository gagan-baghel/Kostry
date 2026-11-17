import type React from 'react';
/**
 * Story types for frontend usage
 * Derived from IStory model but tailored for client-side consumption
 */

import { Author } from './user';

/** Story statistics */
export interface StoryStats {
    totalChapters: number;
    totalBranches: number;
    totalReads: number;
    totalLikes: number;
}

/** Why a recommended story is in the viewer's feed. */
export interface FeedReason {
    kind:
        | 'continue'
        | 'branched_by_follow'
        | 'liked_by_follow'
        | 'similar_readers'
        | 'interest'
        | 'rising'
        | 'new_voice'
        | 'trending'
        | 'own';
    text: string;
}

/** Negative feedback a reader can give on a recommended story. */
export type FeedFeedbackKind = 'not_interested' | 'mute_author';

/** Full story data as returned from API */
export interface Story {
    _id: string;
    title: string;
    slug: string;
    description: string;
    author: Author;
    genre: string;
    tags: string[];
    coverImage?: string;
    /** Absent from feed responses, which only ever carry published stories. */
    status?: 'draft' | 'published' | 'archived';
    collaborationSettings?: {
        allowContributions: boolean;
        requireApproval: boolean;
        allowedContributors?: string[];
    };
    stats: StoryStats;
    createdAt: string;
    updatedAt?: string;
    isLiked?: boolean;
    isBookmarked?: boolean;
    reason?: FeedReason | null;
    /** Set on chapter cards mixed into story lists (bookmarks, recent chapters). */
    type?: 'story' | 'chapter';
}

/** Story data shape for StoryCard component */
export interface StoryCardData {
    _id: string;
    title: string;
    slug?: string;
    description: string;
    genre: string;
    tags?: string[];
    author: Author;
    stats: StoryStats;
    createdAt: string;
    /** Used to distinguish chapter cards in mixed feeds */
    type?: 'story' | 'chapter';
    isLiked?: boolean;
    isBookmarked?: boolean;
    reason?: FeedReason | null;
}

/** Props for StoryCard component */
export interface StoryCardProps {
    story: StoryCardData;
    compact?: boolean;
    variant?: 'feed' | 'profile' | 'bookmarks';
    subtitle?: React.ReactNode;
    /** Present on recommended feeds: enables "Not interested" / "Mute". */
    onFeedback?: (story: StoryCardData, kind: FeedFeedbackKind) => void;
    /** Position within the batch it arrived in; staggers the entrance. */
    index?: number;
}

/** Story list item (minimal data for listings) */
export interface StorySummary {
    _id: string;
    title: string;
    slug: string;
    description: string;
    genre: string;
    author: Author;
    stats: StoryStats;
    createdAt: string;
}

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
    status: 'draft' | 'published' | 'archived';
    collaborationSettings: {
        allowContributions: boolean;
        requireApproval: boolean;
        allowedContributors?: string[];
    };
    stats: StoryStats;
    createdAt: string;
    updatedAt: string;
    isLiked?: boolean;
    isBookmarked?: boolean;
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
}

/** Props for StoryCard component */
export interface StoryCardProps {
    story: StoryCardData;
    compact?: boolean;
    variant?: 'feed' | 'profile' | 'bookmarks';
    subtitle?: string;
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

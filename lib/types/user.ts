/**
 * User types for frontend usage
 * Derived from IUser model but tailored for client-side consumption
 */

/** User roles in the system */
export type UserRole = 'reader' | 'writer' | 'moderator' | 'admin';

/** Author information as returned in API responses */
export interface Author {
    _id?: string;
    username: string;
    displayName: string;
    avatar?: string;
    /** Role can be a specific UserRole or any string for flexibility */
    role?: string;
}

/** User profile for profile pages and settings */
export interface UserProfile extends Author {
    _id: string;
    bio?: string;
    location?: string;
    website?: string;
    achievements: string[];
    followers: string[];
    following: string[];
    createdAt: string;
    updatedAt: string;
}

/** Minimal user info for lists and cards */
export interface UserSummary {
    _id: string;
    username: string;
    displayName: string;
    avatar?: string;
}

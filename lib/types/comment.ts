/**
 * Comment types for frontend usage
 * Derived from IComment model but tailored for client-side consumption
 */

import { Author } from './user';

/** Comment target types */
export type CommentTargetType = 'story' | 'chapter' | 'comment';

/** Comment data as returned from API */
export interface Comment {
    _id: string;
    author: Author;
    content: string;
    likes: number;
    userVote?: -1 | 0 | 1;
    createdAt: string;
    parentComment?: string;
    /** Nested replies (populated on demand) */
    replies?: Comment[];
}

/** Props for CommentForm component */
export interface CommentFormProps {
    targetType: CommentTargetType;
    targetId: string;
    parentComment?: string;
    onCommentAdded?: () => void;
    placeholder?: string;
    compact?: boolean;
}

/** Props for threaded comment display */
export interface ThreadedCommentProps {
    comment: Comment;
    depth: number;
    targetType: CommentTargetType;
    targetId: string;
    onReplyAdded?: () => void;
}

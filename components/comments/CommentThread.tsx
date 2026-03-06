'use client';

import { useState, useEffect, useCallback, useMemo } from 'react';
import { CommentForm } from './CommentForm';
import { ThreadedComment } from './ThreadedComment';
import { CommentSkeleton } from '@/components/skeletons/CommentSkeleton';

interface Comment {
    _id: string;
    author: {
        username: string | null;
        displayName: string;
        avatar?: string | null;
        role?: string;
        isAnonymous?: boolean;
    };
    content: string;
    likes: number;
    userVote?: -1 | 0 | 1;
    createdAt: string;
    parentComment?: string;
    replies?: Comment[];
}

interface CommentThreadProps {
    targetType: 'story' | 'chapter';
    targetId: string;
}

export function CommentThread({ targetType, targetId }: CommentThreadProps) {
    const [comments, setComments] = useState<Comment[]>([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState('');

    // PERFORMANCE: Memoize fetchComments
    const fetchComments = useCallback(async () => {
        try {
            setLoading(true);
            setError('');
            const response = await fetch(
                `/api/comments?targetType=${targetType}&targetId=${targetId}`
            );

            if (response.ok) {
                const data = await response.json();
                setComments(data.comments);
            } else {
                const data = await response.json().catch(() => ({}));
                setError(data.error || 'Unable to load comments right now.');
            }
        } catch (error) {
            console.error('Failed to fetch comments:', error);
            setError('Unable to load comments right now.');
        } finally {
            setLoading(false);
        }
    }, [targetType, targetId]);

    useEffect(() => {
        fetchComments();
    }, [fetchComments]);

    // PERFORMANCE: Memoize comment tree building
    const commentTree = useMemo(() => {
        const commentMap = new Map<string, Comment & { replies: Comment[] }>();
        const rootComments: Comment[] = [];

        // First pass: create map with replies array
        comments.forEach(comment => {
            commentMap.set(comment._id, { ...comment, replies: [] });
        });

        // Second pass: build tree structure
        comments.forEach(comment => {
            const commentWithReplies = commentMap.get(comment._id)!;
            if (comment.parentComment) {
                const parent = commentMap.get(comment.parentComment);
                if (parent) {
                    parent.replies.push(commentWithReplies);
                }
            } else {
                rootComments.push(commentWithReplies);
            }
        });

        return rootComments;
    }, [comments]);

    return (
        <div className="space-y-0">
            {/* Minimal header */}
            <div className="flex items-center justify-between mb-4">
                <h3 className="text-base sm:text-lg font-semibold text-foreground">
                    {comments.length} {comments.length === 1 ? 'Comment' : 'Comments'}
                </h3>
            </div>

            {/* Comment form */}
            <div className="mb-6">
                <CommentForm
                    targetType={targetType}
                    targetId={targetId}
                    onCommentAdded={fetchComments}
                />
            </div>

            {/* Comments */}
            {loading ? (
                <div className="space-y-4">
                    <CommentSkeleton count={3} />
                </div>
            ) : error ? (
                <div className="text-center py-8 text-sm text-muted-foreground">
                    {error}
                </div>
            ) : commentTree.length === 0 ? (
                <div className="text-center py-8 text-sm text-muted-foreground">
                    No comments yet. Be the first to comment!
                </div>
            ) : (
                <div className="space-y-0 border-t border-border">
                    {commentTree.map((comment) => (
                        <ThreadedComment
                            key={comment._id}
                            comment={comment}
                            depth={0}
                            targetType={targetType}
                            targetId={targetId}
                            onReplyAdded={fetchComments}
                        />
                    ))}
                </div>
            )}
        </div>
    );
}

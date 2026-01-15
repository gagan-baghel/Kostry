'use client';

import { useState, useEffect } from 'react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { CommentForm } from './CommentForm';
import { CommentItem } from './CommentItem';
import { CommentSkeleton } from '@/components/skeletons/CommentSkeleton';
import { MessageCircle } from 'lucide-react';

interface Comment {
    _id: string;
    author: {
        username: string;
        displayName: string;
        avatar?: string;
    };
    content: string;
    likes: number;
    createdAt: string;
    parentComment?: string;
}

interface CommentThreadProps {
    targetType: 'story' | 'chapter';
    targetId: string;
}

export function CommentThread({ targetType, targetId }: CommentThreadProps) {
    const [comments, setComments] = useState<Comment[]>([]);
    const [loading, setLoading] = useState(true);

    useEffect(() => {
        fetchComments();
    }, [targetType, targetId]);

    const fetchComments = async () => {
        try {
            setLoading(true);
            const response = await fetch(
                `/api/comments?targetType=${targetType}&targetId=${targetId}`
            );

            if (response.ok) {
                const data = await response.json();
                setComments(data.comments);
            }
        } catch (error) {
            console.error('Failed to fetch comments:', error);
        } finally {
            setLoading(false);
        }
    };

    return (
        <Card className="bg-card/50 backdrop-blur">
            <CardHeader>
                <CardTitle className="flex items-center gap-2">
                    <MessageCircle className="h-5 w-5 text-purple-400" />
                    Comments ({comments.length})
                </CardTitle>
            </CardHeader>
            <CardContent className="space-y-6">
                <CommentForm
                    targetType={targetType}
                    targetId={targetId}
                    onCommentAdded={fetchComments}
                />

                {loading ? (
                    <div className="space-y-4">
                        <CommentSkeleton count={3} />
                    </div>
                ) : comments.length === 0 ? (
                    <div className="text-center py-8 text-muted-foreground">
                        No comments yet. Be the first to comment!
                    </div>
                ) : (
                    <div className="space-y-4">
                        {comments.map((comment) => (
                            <CommentItem
                                key={comment._id}
                                comment={comment}
                                onReplyAdded={fetchComments}
                            />
                        ))}
                    </div>
                )}
            </CardContent>
        </Card>
    );
}

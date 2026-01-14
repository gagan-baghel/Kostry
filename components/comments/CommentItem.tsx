'use client';

import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { CommentForm } from './CommentForm';
import { Heart, Reply, User as UserIcon } from 'lucide-react';
import { useAuth } from '@/lib/contexts/AuthContext';
import Link from 'next/link';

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

interface CommentItemProps {
    comment: Comment;
    onReplyAdded?: () => void;
}

export function CommentItem({ comment, onReplyAdded }: CommentItemProps) {
    const { user } = useAuth();
    const [showReplyForm, setShowReplyForm] = useState(false);
    const [liked, setLiked] = useState(false);
    const [likeCount, setLikeCount] = useState(comment.likes);

    const handleLike = async () => {
        // TODO: Implement like API
        setLiked(!liked);
        setLikeCount(liked ? likeCount - 1 : likeCount + 1);
    };

    const handleReplySubmitted = () => {
        setShowReplyForm(false);
        if (onReplyAdded) {
            onReplyAdded();
        }
    };

    const timeAgo = (date: string) => {
        const seconds = Math.floor((new Date().getTime() - new Date(date).getTime()) / 1000);

        if (seconds < 60) return 'just now';
        if (seconds < 3600) return `${Math.floor(seconds / 60)}m ago`;
        if (seconds < 86400) return `${Math.floor(seconds / 3600)}h ago`;
        if (seconds < 604800) return `${Math.floor(seconds / 86400)}d ago`;
        return new Date(date).toLocaleDateString();
    };

    return (
        <div className="space-y-3">
            <div className="flex gap-3">
                {/* Avatar */}
                <Link href={`/profile/${comment.author.username}`}>
                    <div className="h-10 w-10 rounded-full bg-gradient-to-br from-purple-500 to-blue-500 flex items-center justify-center text-sm font-bold text-white shrink-0 cursor-pointer hover:opacity-80 transition-opacity">
                        {comment.author.displayName.charAt(0).toUpperCase()}
                    </div>
                </Link>

                {/* Comment Content */}
                <div className="flex-1 space-y-2">
                    <div className="bg-background/50 rounded-lg p-3">
                        <div className="flex items-center gap-2 mb-1">
                            <Link
                                href={`/profile/${comment.author.username}`}
                                className="font-semibold text-sm hover:text-amber-500 transition-colors"
                            >
                                {comment.author.displayName}
                            </Link>
                            <span className="text-xs text-muted-foreground">
                                {timeAgo(comment.createdAt)}
                            </span>
                        </div>
                        <p className="text-sm whitespace-pre-wrap">{comment.content}</p>
                    </div>

                    {/* Actions */}
                    <div className="flex items-center gap-4 text-sm">
                        <Button
                            variant="ghost"
                            size="sm"
                            onClick={handleLike}
                            className={`h-auto py-1 px-2 ${liked ? 'text-pink-500' : 'text-muted-foreground'}`}
                        >
                            <Heart className={`h-4 w-4 mr-1 ${liked ? 'fill-current' : ''}`} />
                            {likeCount > 0 && likeCount}
                        </Button>

                        {user && (
                            <Button
                                variant="ghost"
                                size="sm"
                                onClick={() => setShowReplyForm(!showReplyForm)}
                                className="h-auto py-1 px-2 text-muted-foreground"
                            >
                                <Reply className="h-4 w-4 mr-1" />
                                Reply
                            </Button>
                        )}
                    </div>

                    {/* Reply Form */}
                    {showReplyForm && (
                        <div className="mt-3 pl-4 border-l-2 border-amber-500/30">
                            <CommentForm
                                targetType="comment"
                                targetId={comment._id}
                                parentComment={comment._id}
                                onCommentAdded={handleReplySubmitted}
                                placeholder="Write a reply..."
                            />
                        </div>
                    )}
                </div>
            </div>
        </div>
    );
}

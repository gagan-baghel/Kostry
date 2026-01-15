'use client';

import React, { useState, useCallback, useMemo } from 'react';
import { ChevronUp, ChevronDown, MoreHorizontal, MessageSquare } from 'lucide-react';
import Link from 'next/link';
import { useAuth } from '@/lib/contexts/AuthContext';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
    DropdownMenu,
    DropdownMenuContent,
    DropdownMenuItem,
    DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { CommentForm } from './CommentForm';
import { cn } from '@/lib/utils';

interface Comment {
    _id: string;
    author: {
        username: string;
        displayName: string;
        avatar?: string;
        role?: string;
    };
    content: string;
    likes: number;
    createdAt: string;
    parentComment?: string;
    replies?: Comment[];
}

interface ThreadedCommentProps {
    comment: Comment;
    depth: number;
    targetType: 'story' | 'chapter';
    targetId: string;
    onReplyAdded?: () => void;
}

export const ThreadedComment = React.memo(function ThreadedComment({
    comment,
    depth,
    targetType,
    targetId,
    onReplyAdded
}: ThreadedCommentProps) {
    const { user } = useAuth();
    const [showReplyForm, setShowReplyForm] = useState(false);
    const [collapsed, setCollapsed] = useState(false);
    const [voted, setVoted] = useState<'up' | 'down' | null>(null);
    const [score, setScore] = useState(comment.likes || 0);

    // PERFORMANCE: Memoize timeAgo computation
    const timeAgo = useMemo(() => {
        const seconds = Math.floor((new Date().getTime() - new Date(comment.createdAt).getTime()) / 1000);
        if (seconds < 60) return 'just now';
        if (seconds < 3600) return `${Math.floor(seconds / 60)}m`;
        if (seconds < 86400) return `${Math.floor(seconds / 3600)}h`;
        if (seconds < 604800) return `${Math.floor(seconds / 86400)}d`;
        return `${Math.floor(seconds / 604800)}w`;
    }, [comment.createdAt]);

    // PERFORMANCE: Memoize vote handlers
    const handleUpvote = useCallback(() => {
        if (voted === 'up') {
            setVoted(null);
            setScore(score - 1);
        } else {
            setVoted('up');
            setScore(voted === 'down' ? score + 2 : score + 1);
        }
        // TODO: API call for vote
    }, [voted, score]);

    const handleDownvote = useCallback(() => {
        if (voted === 'down') {
            setVoted(null);
            setScore(score + 1);
        } else {
            setVoted('down');
            setScore(voted === 'up' ? score - 2 : score - 1);
        }
        // TODO: API call for vote
    }, [voted, score]);

    const handleReplySubmitted = useCallback(() => {
        setShowReplyForm(false);
        if (onReplyAdded) {
            onReplyAdded();
        }
    }, [onReplyAdded]);

    const toggleCollapse = useCallback(() => {
        setCollapsed(!collapsed);
    }, [collapsed]);

    // Calculate indentation (12px per level on desktop, 8px on mobile)
    const indentClass = depth > 0 ? `ml-3 sm:ml-4 md:ml-6` : '';
    const hasReplies = comment.replies && comment.replies.length > 0;

    return (
        <div className="relative">
            <div className={cn("flex gap-2 py-2", depth > 0 && "ml-6 sm:ml-8 md:ml-10")}>
                {/* Left side: Collapse button + Thread line */}
                <div className="relative flex flex-col items-center shrink-0">
                    {/* Collapse button or avatar */}
                    {hasReplies ? (
                        <button
                            onClick={toggleCollapse}
                            className="text-muted-foreground hover:text-foreground transition-colors text-base leading-none mt-0.5"
                            aria-label={collapsed ? "Expand thread" : "Collapse thread"}
                        >
                            {collapsed ? '⊕' : '⊖'}
                        </button>
                    ) : (
                        <Avatar className="h-6 w-6 sm:h-7 sm:w-7 shrink-0 mt-0.5">
                            <AvatarImage src={comment.author.avatar} />
                            <AvatarFallback className="bg-gradient-to-br from-purple-500 to-blue-500 text-white text-[10px] sm:text-xs">
                                {comment.author.displayName.charAt(0).toUpperCase()}
                            </AvatarFallback>
                        </Avatar>
                    )}

                    {/* Vertical thread line */}
                    {!collapsed && hasReplies && (
                        <div className="w-0.5 flex-1 bg-border mt-1" />
                    )}
                </div>

                {/* Vote Stack */}
                <div className="flex flex-col items-center gap-0.5 w-6 sm:w-8 shrink-0 pt-0.5">
                    <button
                        onClick={handleUpvote}
                        className={cn(
                            "p-0.5 sm:p-1 hover:bg-primary/10 rounded transition-colors",
                            !user && "opacity-50 cursor-not-allowed"
                        )}
                        disabled={!user}
                        aria-label="Upvote"
                    >
                        <ChevronUp
                            className={cn(
                                "h-4 w-4 sm:h-5 sm:w-5",
                                voted === 'up' ? 'text-orange-500 fill-orange-500' : 'text-muted-foreground'
                            )}
                        />
                    </button>
                    <span
                        className={cn(
                            "text-[10px] sm:text-xs font-bold tabular-nums",
                            voted === 'up' && "text-orange-500",
                            voted === 'down' && "text-blue-500",
                            !voted && "text-foreground"
                        )}
                    >
                        {score}
                    </span>
                    <button
                        onClick={handleDownvote}
                        className={cn(
                            "p-0.5 sm:p-1 hover:bg-primary/10 rounded transition-colors",
                            !user && "opacity-50 cursor-not-allowed"
                        )}
                        disabled={!user}
                        aria-label="Downvote"
                    >
                        <ChevronDown
                            className={cn(
                                "h-4 w-4 sm:h-5 sm:w-5",
                                voted === 'down' ? 'text-blue-500 fill-blue-500' : 'text-muted-foreground'
                            )}
                        />
                    </button>
                </div>

                {/* Comment Content */}
                <div className="flex-1 min-w-0">
                    {/* Header */}
                    <div className="flex items-center gap-1.5 sm:gap-2 flex-wrap">
                        {/* Show avatar for comments with replies (since collapse button replaces it) */}
                        {hasReplies && (
                            <Avatar className="h-5 w-5 sm:h-6 sm:w-6 shrink-0">
                                <AvatarImage src={comment.author.avatar} />
                                <AvatarFallback className="bg-gradient-to-br from-purple-500 to-blue-500 text-white text-[10px] sm:text-xs">
                                    {comment.author.displayName.charAt(0).toUpperCase()}
                                </AvatarFallback>
                            </Avatar>
                        )}

                        <Link
                            href={`/profile/${comment.author.username}`}
                            className="font-bold text-xs sm:text-sm hover:underline truncate"
                        >
                            {comment.author.displayName}
                        </Link>

                        {comment.author.role && (
                            <Badge className="h-4 px-1.5 text-[9px] sm:text-[10px] shrink-0 bg-yellow-400/80 text-black border-yellow-500/50">
                                {comment.author.role}
                            </Badge>
                        )}

                        <span className="text-muted-foreground text-[10px] sm:text-xs shrink-0">
                            • {timeAgo}
                        </span>
                    </div>

                    {/* Comment Text */}
                    {!collapsed && (
                        <>
                            <p className="text-xs sm:text-sm text-foreground/90 mt-1 whitespace-pre-wrap break-words">
                                {comment.content}
                            </p>

                            {/* Action Row */}
                            <div className="flex items-center gap-3 sm:gap-4 mt-1.5 text-[11px] sm:text-xs">
                                {user && (
                                    <button
                                        onClick={() => setShowReplyForm(!showReplyForm)}
                                        className="text-muted-foreground hover:text-foreground font-medium flex items-center gap-1"
                                    >
                                        <MessageSquare className="h-3 w-3" />
                                        Reply
                                    </button>
                                )}

                                <button className="text-muted-foreground hover:text-foreground font-medium">
                                    Award
                                </button>

                                <button className="text-muted-foreground hover:text-foreground font-medium">
                                    Share
                                </button>

                                <DropdownMenu>
                                    <DropdownMenuTrigger asChild>
                                        <button className="text-muted-foreground hover:text-foreground" aria-label="More options">
                                            <MoreHorizontal className="h-3.5 w-3.5" />
                                        </button>
                                    </DropdownMenuTrigger>
                                    <DropdownMenuContent align="start" className="w-32">
                                        <DropdownMenuItem className="text-xs">Report</DropdownMenuItem>
                                    </DropdownMenuContent>
                                </DropdownMenu>
                            </div>

                            {/* Reply Form */}
                            {showReplyForm && (
                                <div className="mt-3">
                                    <CommentForm
                                        targetType={targetType}
                                        targetId={targetId}
                                        parentComment={comment._id}
                                        onCommentAdded={handleReplySubmitted}
                                        placeholder="Write a reply..."
                                        compact
                                    />
                                </div>
                            )}
                        </>
                    )}

                    {/* Collapsed state */}
                    {collapsed && hasReplies && (
                        <p className="text-xs text-muted-foreground mt-1">
                            {comment.replies!.length} {comment.replies!.length === 1 ? 'reply' : 'replies'}
                        </p>
                    )}
                </div>
            </div>

            {/* Nested Replies */}
            {!collapsed && hasReplies && (
                <div className="space-y-0">
                    {comment.replies!.map((reply) => (
                        <ThreadedComment
                            key={reply._id}
                            comment={reply}
                            depth={depth + 1}
                            targetType={targetType}
                            targetId={targetId}
                            onReplyAdded={onReplyAdded}
                        />
                    ))}
                </div>
            )}
        </div>
    );
});

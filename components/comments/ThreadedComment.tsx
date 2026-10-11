'use client';

import React, { useState, useCallback, useMemo, useEffect } from 'react';
import { ChevronUp, ChevronDown, MoreHorizontal, MessageSquare } from 'lucide-react';
import Link from 'next/link';
import { useAuth } from '@/lib/contexts/AuthContext';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Badge } from '@/components/ui/badge';
import {
    DropdownMenu,
    DropdownMenuContent,
    DropdownMenuItem,
    DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { CommentForm } from './CommentForm';
import { cn } from '@/lib/utils';
import { RollingNumber } from '@/components/motion/client';
import type { ThreadedCommentProps } from '@/lib/types';
import { useReportDialog } from '@/components/reporting/ReportDialogProvider';

export const ThreadedComment = React.memo(function ThreadedComment({
    comment,
    depth,
    targetType,
    targetId,
    onReplyAdded
}: ThreadedCommentProps) {
    const { user } = useAuth();
    const { openReportDialog } = useReportDialog();
    const [showReplyForm, setShowReplyForm] = useState(false);
    const [collapsed, setCollapsed] = useState(false);
    const [localVoted, setLocalVoted] = useState<'up' | 'down' | null | undefined>(undefined);
    const [localScore, setLocalScore] = useState<number | undefined>(undefined);
    const [voteError, setVoteError] = useState('');
    const [voteLoading, setVoteLoading] = useState(false);
    const [reporting, setReporting] = useState(false);
    const authorUsername = typeof comment.author.username === 'string' && comment.author.username.trim()
        ? comment.author.username
        : null;
    const remoteVote = comment.userVote === 1 ? 'up' : comment.userVote === -1 ? 'down' : null;
    const voted = localVoted === undefined ? remoteVote : localVoted;
    const score = localScore ?? (comment.likes || 0);

    // PERFORMANCE: Memoize timeAgo computation
    const timeAgo = useMemo(() => {
        const seconds = Math.floor((new Date().getTime() - new Date(comment.createdAt).getTime()) / 1000);
        if (seconds < 60) return 'just now';
        if (seconds < 3600) return `${Math.floor(seconds / 60)}m`;
        if (seconds < 86400) return `${Math.floor(seconds / 3600)}h`;
        if (seconds < 604800) return `${Math.floor(seconds / 86400)}d`;
        return `${Math.floor(seconds / 604800)}w`;
    }, [comment.createdAt]);

    useEffect(() => {
        setLocalVoted(undefined);
        setLocalScore(undefined);
    }, [comment._id, comment.userVote, comment.likes, user?._id]);

    const submitVote = useCallback(async (value: 1 | -1) => {
        if (!user || voteLoading) return;
        setVoteError('');
        setVoteLoading(true);

        try {
            const response = await fetch('/api/comments/vote', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                credentials: 'include',
                body: JSON.stringify({
                    commentId: comment._id,
                    value,
                }),
            });

            const data = await response.json().catch(() => ({}));
            if (!response.ok) {
                throw new Error(data.error || 'Unable to update vote right now.');
            }

            setLocalScore(typeof data.likes === 'number' ? data.likes : score);
            setLocalVoted(data.userVote === 1 ? 'up' : data.userVote === -1 ? 'down' : null);
        } catch (error: any) {
            setVoteError(error.message || 'Unable to update vote right now.');
        } finally {
            setVoteLoading(false);
        }
    }, [comment._id, score, user, voteLoading]);

    const handleUpvote = useCallback(() => {
        if (!user) {
            setVoteError('Log in to vote.');
            return;
        }
        submitVote(1);
    }, [submitVote, user]);

    const handleDownvote = useCallback(() => {
        if (!user) {
            setVoteError('Log in to vote.');
            return;
        }
        submitVote(-1);
    }, [submitVote, user]);

    const handleReplySubmitted = useCallback(() => {
        setShowReplyForm(false);
        if (onReplyAdded) {
            onReplyAdded();
        }
    }, [onReplyAdded]);

    const handleReport = useCallback(async () => {
        if (reporting) {
            return;
        }

        setReporting(true);
        try {
            setVoteError('');
            await openReportDialog({
                subjectType: 'comment',
                subjectId: comment._id,
                label: 'comment',
            });
        } finally {
            setReporting(false);
        }
    }, [comment._id, openReportDialog, reporting]);

    const canDelete = !!user && (
        user.role === 'moderator' ||
        user.role === 'admin' ||
        String(user._id) === String(comment.author._id)
    );
    const [deleting, setDeleting] = useState(false);

    const handleDelete = useCallback(async () => {
        const replies = comment.replies?.length ? ' and its replies' : '';
        if (deleting || !window.confirm(`Delete this comment${replies}? This can't be undone.`)) {
            return;
        }
        setDeleting(true);
        setVoteError('');
        try {
            const response = await fetch(`/api/comments?id=${encodeURIComponent(comment._id)}`, {
                method: 'DELETE',
                credentials: 'include',
            });
            if (!response.ok) {
                const data = await response.json().catch(() => ({}));
                throw new Error(data.error || 'Unable to delete this comment.');
            }
            onReplyAdded?.();
        } catch (error: any) {
            setVoteError(error.message || 'Unable to delete this comment.');
            setDeleting(false);
        }
    }, [comment._id, comment.replies?.length, deleting, onReplyAdded]);

    const toggleCollapse = useCallback(() => {
        setCollapsed((current) => !current);
    }, []);

    // Calculate indentation (12px per level on desktop, 8px on mobile)
    const hasReplies = comment.replies && comment.replies.length > 0;

    return (
        <div className="relative animate-rise">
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
                            <AvatarImage src={comment.author.avatar || undefined} />
                            <AvatarFallback className="bg-primary/20 text-primary text-[10px] sm:text-xs">
                                {comment.author.displayName.charAt(0).toUpperCase()}
                            </AvatarFallback>
                        </Avatar>
                    )}

                    {/* Vertical thread line */}
                    {!collapsed && hasReplies && (
                        <div className="w-0.5 flex-1 bg-border mt-1 origin-top animate-[grow-y_0.6s_var(--ease-out-expo)_backwards]" />
                    )}
                </div>

                {/* Vote Stack */}
                <div className="flex flex-col items-center gap-0.5 w-6 sm:w-8 shrink-0 pt-0.5">
                    <button
                        onClick={handleUpvote}
                        className={cn(
                            "p-0.5 sm:p-1 hover:bg-primary/10 rounded transition-colors",
                            (!user || voteLoading) && "opacity-50 cursor-not-allowed"
                        )}
                        disabled={!user || voteLoading}
                        aria-label="Upvote"
                    >
                        <ChevronUp
                            className={cn(
                                "h-4 w-4 sm:h-5 sm:w-5 transition-[scale,translate,color,fill] duration-500 ease-spring",
                                voted === 'up'
                                    ? 'text-primary fill-primary scale-125 -translate-y-0.5'
                                    : 'text-muted-foreground scale-100'
                            )}
                        />
                    </button>
                    <span
                        className={cn(
                            "text-[10px] sm:text-xs font-bold tabular-nums transition-[scale,color] duration-500 ease-spring",
                            voted === 'up' && "text-primary scale-110",
                            voted === 'down' && "text-muted-foreground scale-95",
                            !voted && "text-foreground"
                        )}
                    >
                        <RollingNumber value={score} />
                    </span>
                    <button
                        onClick={handleDownvote}
                        className={cn(
                            "p-0.5 sm:p-1 hover:bg-primary/10 rounded transition-colors",
                            (!user || voteLoading) && "opacity-50 cursor-not-allowed"
                        )}
                        disabled={!user || voteLoading}
                        aria-label="Downvote"
                    >
                        <ChevronDown
                            className={cn(
                                "h-4 w-4 sm:h-5 sm:w-5 transition-[scale,translate,fill] duration-500 ease-spring",
                                voted === 'down'
                                    ? 'text-muted-foreground fill-muted-foreground scale-125 translate-y-0.5'
                                    : 'text-muted-foreground scale-100'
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
                                <AvatarImage src={comment.author.avatar || undefined} />
                                <AvatarFallback className="bg-gradient-to-br from-purple-500 to-blue-500 text-white text-[10px] sm:text-xs">
                                    {comment.author.displayName.charAt(0).toUpperCase()}
                                </AvatarFallback>
                            </Avatar>
                        )}

                        {authorUsername ? (
                            <Link
                                href={`/profile/${authorUsername}`}
                                className="font-bold text-xs sm:text-sm hover:underline truncate"
                            >
                                {comment.author.displayName}
                            </Link>
                        ) : (
                            <span className="font-bold text-xs sm:text-sm truncate">
                                {comment.author.displayName}
                            </span>
                        )}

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

                                <DropdownMenu>
                                    <DropdownMenuTrigger asChild>
                                        <button className="text-muted-foreground hover:text-foreground" aria-label="More options">
                                            <MoreHorizontal className="h-3.5 w-3.5" />
                                        </button>
                                    </DropdownMenuTrigger>
                                    <DropdownMenuContent align="start" className="w-32">
                                        <DropdownMenuItem className="text-xs" onClick={handleReport} disabled={reporting}>
                                            {reporting ? 'Reporting...' : 'Report'}
                                        </DropdownMenuItem>
                                        {canDelete && (
                                            <DropdownMenuItem className="text-xs text-destructive" onClick={handleDelete} disabled={deleting}>
                                                {deleting ? 'Deleting...' : 'Delete'}
                                            </DropdownMenuItem>
                                        )}
                                    </DropdownMenuContent>
                                </DropdownMenu>
                            </div>

                            {voteError && (
                                <div className="text-[11px] text-destructive mt-1">
                                    {voteError}
                                </div>
                            )}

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

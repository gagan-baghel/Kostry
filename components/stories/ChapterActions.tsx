'use client';

import React, { useCallback } from 'react';
import {
    Heart,
    MessageCircle,
    Bookmark,
    Flag,
    Share2,
} from 'lucide-react';
import { ActionButton } from './ActionButton';

export interface ChapterActionStats {
    likes: number;
    comments: number;
    liked: boolean;
    bookmarked: boolean;
    likeBurst?: number;
    bookmarkBurst?: number;
}

export interface ChapterActionHandlers {
    handleLike: () => void;
    handleBookmark: () => void;
    handleShare: () => void;
    handleReport: () => void;
}

interface ChapterActionsProps {
    variant?: 'desktop' | 'mobile';
    stats: ChapterActionStats;
    actions: ChapterActionHandlers;
}

export const ChapterActions = React.memo(function ChapterActions({ variant = 'desktop', stats, actions }: ChapterActionsProps) {
    const handleScrollToComments = useCallback(() => {
        document.getElementById('comments')?.scrollIntoView({ behavior: 'smooth' });
    }, []);

    // Desktop variant: Rounded panel with backdrop blur
    if (variant === 'desktop') {
        return (
            <div className="bg-white/[0.02] backdrop-blur-sm border border-white/5 rounded-2xl p-4 flex justify-between items-center">
                <div className="flex gap-2">
                    <ActionButton
                        icon={Heart}
                        label={stats.likes.toString()}
                        active={stats.liked}
                        burst={stats.likeBurst}
                        onClick={actions.handleLike}
                        ariaLabel={stats.liked ? `Unlike (${stats.likes})` : `Like (${stats.likes})`}
                    />
                    <ActionButton
                        icon={MessageCircle}
                        label={stats.comments.toString()}
                        onClick={handleScrollToComments}
                        ariaLabel={`View comments (${stats.comments})`}
                    />
                </div>
                <div className="flex gap-2">
                    <ActionButton
                        icon={Bookmark}
                        active={stats.bookmarked}
                        burst={stats.bookmarkBurst}
                        onClick={actions.handleBookmark}
                        ariaLabel={stats.bookmarked ? 'Remove bookmark' : 'Bookmark'}
                    />
                    <ActionButton icon={Share2} onClick={actions.handleShare} ariaLabel="Share" />
                    <ActionButton icon={Flag} onClick={actions.handleReport} ariaLabel="Report chapter" />
                </div>
            </div>
        );
    }

    // Mobile/Tablet variant: Border-top/bottom divider with same circular buttons
    // Shows on screens < 1024px (mobile + tablet), hides on desktop where sidebar appears
    return (
        <div className="lg:hidden w-full py-2 my-6 border-y border-white/5">
            <div className="flex justify-between items-center px-2">
                <div className="flex gap-2">
                    <ActionButton
                        icon={Heart}
                        label={stats.likes.toString()}
                        active={stats.liked}
                        burst={stats.likeBurst}
                        onClick={actions.handleLike}
                        ariaLabel={stats.liked ? `Unlike (${stats.likes})` : `Like (${stats.likes})`}
                    />
                    <ActionButton
                        icon={MessageCircle}
                        label={stats.comments.toString()}
                        onClick={handleScrollToComments}
                        ariaLabel={`View comments (${stats.comments})`}
                    />
                    <ActionButton
                        icon={Bookmark}
                        active={stats.bookmarked}
                        burst={stats.bookmarkBurst}
                        onClick={actions.handleBookmark}
                        ariaLabel={stats.bookmarked ? 'Remove bookmark' : 'Bookmark'}
                    />
                </div>
                <div className="flex gap-2">
                    <ActionButton icon={Share2} onClick={actions.handleShare} ariaLabel="Share" />
                    <ActionButton icon={Flag} onClick={actions.handleReport} ariaLabel="Report chapter" />
                </div>
            </div>
        </div>
    );
});

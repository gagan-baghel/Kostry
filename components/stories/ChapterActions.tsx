'use client';

import {
    Heart,
    MessageCircle,
    Bookmark,
    Share2,
} from 'lucide-react';
import { ActionButton } from './ActionButton';

interface ChapterActionsProps {
    variant?: 'desktop' | 'mobile';
    stats: {
        likes: number;
        comments: number;
        liked: boolean;
        bookmarked: boolean;
    };
    actions: {
        handleLike: () => void;
        handleBookmark: () => void;
        handleShare: () => void;
    };
}

export function ChapterActions({ variant = 'desktop', stats, actions }: ChapterActionsProps) {
    // Desktop variant: Rounded panel with backdrop blur
    if (variant === 'desktop') {
        return (
            <div className="bg-white/[0.02] backdrop-blur-sm border border-white/5 rounded-2xl p-4 flex justify-between items-center">
                <div className="flex gap-2">
                    <ActionButton
                        icon={Heart}
                        label={stats.likes.toString()}
                        active={stats.liked}
                        onClick={actions.handleLike}
                        ariaLabel={stats.liked ? `Unlike (${stats.likes})` : `Like (${stats.likes})`}
                    />
                    <ActionButton
                        icon={MessageCircle}
                        label={stats.comments.toString()}
                        onClick={() => document.getElementById('comments')?.scrollIntoView({ behavior: 'smooth' })}
                        ariaLabel={`View comments (${stats.comments})`}
                    />
                </div>
                <div className="flex gap-2">
                    <ActionButton
                        icon={Bookmark}
                        active={stats.bookmarked}
                        onClick={actions.handleBookmark}
                        ariaLabel={stats.bookmarked ? 'Remove bookmark' : 'Bookmark'}
                    />
                    <ActionButton icon={Share2} onClick={actions.handleShare} ariaLabel="Share" />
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
                        onClick={actions.handleLike}
                        ariaLabel={stats.liked ? `Unlike (${stats.likes})` : `Like (${stats.likes})`}
                    />
                    <ActionButton
                        icon={MessageCircle}
                        label={stats.comments.toString()}
                        onClick={() => document.getElementById('comments')?.scrollIntoView({ behavior: 'smooth' })}
                        ariaLabel={`View comments (${stats.comments})`}
                    />
                    <ActionButton
                        icon={Bookmark}
                        active={stats.bookmarked}
                        onClick={actions.handleBookmark}
                        ariaLabel={stats.bookmarked ? 'Remove bookmark' : 'Bookmark'}
                    />
                </div>
                <ActionButton icon={Share2} onClick={actions.handleShare} ariaLabel="Share" />
            </div>
        </div>
    );
}

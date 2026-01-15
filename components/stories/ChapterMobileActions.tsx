'use client';

import {
    Heart,
    MessageCircle,
    Bookmark,
    Share2,
} from 'lucide-react';

interface ChapterMobileActionsProps {
    stats: {
        likes: number;
        comments: number;
        reads: number;
        liked: boolean;
        bookmarked: boolean;
    };
    actions: {
        handleLike: () => void;
        handleBookmark: () => void;
        handleShare: () => void;
    };
}

export function ChapterMobileActions({ stats, actions }: ChapterMobileActionsProps) {
    return (
        <div className="sm:hidden w-full py-2 my-6 border-y border-white/5">
            <div className="flex justify-between items-center px-2">
                <div className="flex items-center gap-6">
                    <ActionButton
                        icon={Heart}
                        label={stats.likes.toString()}
                        active={stats.liked}
                        onClick={actions.handleLike}
                    />
                    <ActionButton
                        icon={MessageCircle}
                        label={stats.comments.toString()}
                        onClick={() => document.getElementById('comments')?.scrollIntoView({ behavior: 'smooth' })}
                    />
                    <ActionButton
                        icon={Bookmark}
                        active={stats.bookmarked}
                        onClick={actions.handleBookmark}
                    />
                </div>
                <ActionButton icon={Share2} onClick={actions.handleShare} />
            </div>
        </div>
    );
}

function ActionButton({ icon: Icon, label, active, onClick }: { icon: any, label?: string, active?: boolean, onClick?: () => void }) {
    return (
        <button
            onClick={onClick}
            className={`
                flex items-center gap-2 transition-colors duration-200
                ${active ? 'text-amber-500' : 'text-white/60 hover:text-white'}
            `}
        >
            <Icon className={`h-5 w-5 ${active ? 'fill-current' : ''}`} />
            {label && (
                <span className="text-xs font-medium">
                    {label}
                </span>
            )}
        </button>
    );
}

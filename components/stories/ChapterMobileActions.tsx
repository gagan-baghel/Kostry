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
        <div className="sm:hidden fixed bottom-16 left-0 right-0 z-40 p-3 bg-background/95 backdrop-blur-md border-t border-border">
            <div className="flex justify-around items-center max-w-md mx-auto">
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
                flex flex-col items-center gap-1 transition-colors duration-200
                ${active ? 'text-amber-500' : 'text-white/60 hover:text-white'}
            `}
        >
            <Icon className={`h-6 w-6 ${active ? 'fill-current' : ''}`} />
            {label && (
                <span className="text-[10px] font-medium">
                    {label}
                </span>
            )}
        </button>
    );
}

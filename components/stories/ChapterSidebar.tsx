'use client';

import { Link } from 'lucide-react';
// Wait, Link is imported from next/link usually, but lucide-react has a Link icon too. 
// I should be careful. 
import NextLink from 'next/link';
import { Button } from '@/components/ui/button';
import {
    GitBranch,
    ArrowLeft,
    Heart,
    MessageCircle,
    Bookmark,
    Share2,
    Type,
    Flag
} from 'lucide-react';

interface ChapterSidebarProps {
    storyId: string;
    chapter: any;
    branches: any[];
    user: any;
    actions: {
        handleLike: () => void;
        handleBookmark: () => void;
        handleShare: () => void;
    };
    stats: {
        liked: boolean;
        bookmarked: boolean;
    };
}

export function ChapterSidebar({ storyId, chapter, branches, user, actions, stats }: ChapterSidebarProps) {
    if (!chapter) return null;

    return (
        <div className="sticky top-4 space-y-6 pb-20">
            {/* Desktop Actions Panel */}
            <div className="bg-white/[0.02] backdrop-blur-sm border border-white/5 rounded-2xl p-4 flex justify-between items-center">
                <div className="flex gap-2">
                    <ActionButton
                        icon={Heart}
                        label={(chapter.stats?.likes || 0).toString()}
                        active={stats.liked}
                        onClick={actions.handleLike}
                    />
                    <ActionButton
                        icon={MessageCircle}
                        label={(chapter.stats?.comments || 0).toString()}
                        onClick={() => document.getElementById('comments')?.scrollIntoView({ behavior: 'smooth' })}
                    />
                </div>
                <div className="flex gap-2">
                    <ActionButton
                        icon={Bookmark}
                        active={stats.bookmarked}
                        onClick={actions.handleBookmark}
                    />
                    <ActionButton icon={Share2} onClick={actions.handleShare} />
                </div>
            </div>

            {/* Navigation Block */}
            <div className="bg-white/[0.02] backdrop-blur-sm border border-white/5 rounded-2xl p-6">
                <div className="flex items-center gap-2 mb-6">
                    <GitBranch className="h-4 w-4 text-amber-500" />
                    <h3 className="text-xs font-bold text-white/60 uppercase tracking-wider">Navigation</h3>
                </div>

                {chapter.parentChapter ? (
                    <div className="mb-6 pb-6 border-b border-white/5">
                        <h4 className="text-[10px] font-bold text-white/40 uppercase tracking-wider mb-3">
                            {chapter.parentChapter.chapterNumber === '1' ? 'Base Chapter' : 'Previous'}
                        </h4>
                        <NextLink href={`/stories/${storyId}/chapters/${chapter.parentChapter.slug || chapter.parentChapter._id}`}>
                            <div className="group flex items-center gap-3 p-3 rounded-xl bg-white/5 border border-white/5 hover:bg-white/10 hover:border-amber-500/30 transition-all">
                                <div className="h-8 w-8 rounded-full bg-black/40 flex items-center justify-center text-white/40 group-hover:text-amber-500 transition-colors">
                                    <ArrowLeft className="h-4 w-4" />
                                </div>
                                <div className="flex-1 min-w-0">
                                    <div className="text-xs font-medium text-white/80 group-hover:text-white truncate transition-colors">
                                        {chapter.parentChapter.title}
                                    </div>
                                    <div className="text-[10px] text-white/40">
                                        {chapter.parentChapter.chapterNumber === '1' ? 'Story Start' : 'Return to parent'}
                                    </div>
                                </div>
                            </div>
                        </NextLink>
                    </div>
                ) : (
                    <div className="mb-6 pb-6 border-b border-white/5">
                        <h4 className="text-[10px] font-bold text-white/40 uppercase tracking-wider mb-3">
                            Current Location
                        </h4>
                        <div className="group flex items-center gap-3 p-3 rounded-xl bg-amber-500/10 border border-amber-500/20 cursor-default">
                            <div className="h-8 w-8 rounded-full bg-amber-500/20 flex items-center justify-center text-amber-500">
                                <GitBranch className="h-4 w-4" />
                            </div>
                            <div className="flex-1 min-w-0">
                                <div className="text-xs font-medium text-amber-500 truncate">
                                    Base Chapter
                                </div>
                                <div className="text-[10px] text-amber-500/60">
                                    Story Start
                                </div>
                            </div>
                        </div>
                    </div>
                )}

                <div className="flex items-center gap-2 mb-4">
                    <GitBranch className="h-4 w-4 text-amber-500" />
                    <h3 className="text-xs font-bold text-white/60 uppercase tracking-wider">Next Options</h3>
                </div>

                {branches.length > 0 ? (
                    <div className="space-y-4">
                        {branches.map((branch: any) => (
                            <div
                                key={branch._id}
                                className="group cursor-pointer relative pl-4 border-l border-white/10 hover:border-amber-500/50 transition-colors"
                                onClick={() => window.location.href = `/stories/${storyId}/chapters/${branch.slug || branch._id}`}
                            >
                                <div className="text-sm font-medium text-white/80 group-hover:text-white transition-colors line-clamp-2 mb-1">
                                    {branch.title}
                                </div>
                                <div className="flex items-center gap-2 text-[10px] text-white/40">
                                    <span>Ch {branch.chapterNumber}</span>
                                    <span>•</span>
                                    <span>{branch.author.displayName}</span>
                                </div>
                            </div>
                        ))}
                    </div>
                ) : (
                    <div className="text-center py-8">
                        <div className="text-sm text-white/40 mb-4">No continuation yet</div>
                    </div>
                )}

                <div className="mt-8 pt-6 border-t border-white/5">
                    {user ? (
                        <Button
                            className="w-full bg-amber-500 hover:bg-amber-600 text-black font-bold h-10 text-xs tracking-wide uppercase"
                            onClick={() => window.location.href = `/stories/${storyId}/contribute?from=${chapter._id}`}
                        >
                            Write Next Chapter
                        </Button>
                    ) : (
                        <div className="text-center">
                            <Button variant="outline" className="w-full border-white/10 text-white/60 hover:text-white hover:bg-white/5 text-xs">Login to Contribute</Button>
                        </div>
                    )}
                </div>
            </div>

            {/* Visual placeholder */}
            <div className="rounded-2xl border border-white/5 p-6 opacity-50 hover:opacity-100 transition-opacity">
                <h4 className="text-xs font-bold text-white/40 uppercase tracking-wider mb-2">Story Map</h4>
                <div className="h-24 bg-white/5 rounded flex items-center justify-center text-[10px] text-white/20">
                    Visualization Coming Soon
                </div>
            </div>
        </div>
    );
}

function ActionButton({ icon: Icon, label, active, onClick }: { icon: any, label?: string, active?: boolean, onClick?: () => void }) {
    return (
        <button
            onClick={onClick}
            className={`
                h-10 w-10 flex items-center justify-center rounded-full transition-all duration-300 group relative
                ${active ? 'text-amber-500 bg-amber-500/10' : 'text-white/40 hover:text-white hover:bg-white/10'}
            `}
        >
            <Icon className={`h-5 w-5 ${active ? 'fill-current' : ''}`} />
            {label && (
                <span className="absolute left-12 bg-black border border-white/10 px-2 py-1 rounded text-xs text-white opacity-0 group-hover:opacity-100 transition-opacity whitespace-nowrap z-50 pointer-events-none">
                    {label}
                </span>
            )}
        </button>
    );
}

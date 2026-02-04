'use client';

import { useState } from 'react';
import NextLink from 'next/link';
import { Button } from '@/components/ui/button';
import {
    GitBranch,
    ArrowLeft,
    ChevronDown,
    ChevronUp,
} from 'lucide-react';
import { ChapterActions } from './ChapterActions';
import { withCsrf } from '@/lib/utils/csrf';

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

export function ChapterSidebar({
    storyId,
    chapter,
    branches,
    user,
    actions,
    stats
}: ChapterSidebarProps) {
    if (!chapter) return null;

    const canonicalBranches = branches.filter((b: any) => b.branchType === 'canonical');
    const fanBranches = branches.filter((b: any) => b.branchType === 'fanfiction');

    const totalBranches = canonicalBranches.length + fanBranches.length;

    const [isExpanded, setIsExpanded] = useState(totalBranches <= 2);
    const [promoting, setPromoting] = useState(false);
    const [promoted, setPromoted] = useState(false);

    const isStoryAuthor = user && chapter?.story?.author?._id
        ? user._id?.toString() === chapter.story.author._id.toString()
        : false;

    const canPromoteToCanon = isStoryAuthor && chapter.branchType === 'fanfiction' && !promoted;

    const handlePromoteToCanon = async () => {
        if (!canPromoteToCanon || promoting) return;
        setPromoting(true);
        try {
            const response = await fetch(`/api/chapters/${chapter._id}/promote`, {
                method: 'POST',
                credentials: 'include',
                headers: withCsrf(),
            });
            if (!response.ok) {
                const data = await response.json().catch(() => ({}));
                throw new Error(data.error || 'Failed to promote chapter');
            }
            setPromoted(true);
        } catch (error) {
            console.error('Promote to canon failed:', error);
        } finally {
            setPromoting(false);
        }
    };

    const visibleCanonical = isExpanded ? canonicalBranches : canonicalBranches.slice(0, 2);
    const remainingSlots = 2 - visibleCanonical.length;
    const visibleFan =
        isExpanded || remainingSlots <= 0
            ? fanBranches
            : fanBranches.slice(0, remainingSlots);

    return (
        <div className="sticky top-4 space-y-6 pb-20">

            {/* Desktop Actions Panel */}
            <ChapterActions
                variant="desktop"
                stats={{
                    likes: chapter.stats?.likes || 0,
                    comments: chapter.stats?.comments || 0,
                    liked: stats.liked,
                    bookmarked: stats.bookmarked
                }}
                actions={actions}
            />

            {(canPromoteToCanon || promoted) && (
                <div className="bg-white/[0.02] backdrop-blur-sm border border-white/5 rounded-2xl p-4">
                    <div className="text-[10px] font-bold text-white/40 uppercase tracking-wider mb-2">
                        Author Tools
                    </div>
                    <Button
                        onClick={handlePromoteToCanon}
                        className="w-full bg-amber-500/20 hover:bg-amber-500/30 text-amber-300 border border-amber-500/30"
                        disabled={promoting || promoted}
                    >
                        {promoting ? 'Promoting...' : promoted ? 'Canonized' : 'Accept as Canon'}
                    </Button>
                    {promoted && (
                        <div className="mt-2 text-[11px] text-amber-300/80">
                            Chapter promoted to canon.
                        </div>
                    )}
                </div>
            )}

            {/* Navigation Block */}
            <div className="bg-white/[0.02] backdrop-blur-sm border border-white/5 rounded-2xl p-6 flex flex-col max-h-[70vh]">

                {/* Header + Location */}
                <div className="shrink-0">
                    <div className="flex items-center gap-2 mb-6">
                        <GitBranch className="h-4 w-4 text-amber-500" />
                        <h3 className="text-xs font-bold text-white/60 uppercase tracking-wider">
                            Navigation
                        </h3>
                    </div>

                    {chapter.parentChapter ? (
                        <div className="mb-6 pb-6 border-b border-white/5">
                            <h4 className="text-[10px] font-bold text-white/40 uppercase tracking-wider mb-3">
                                {chapter.parentChapter.chapterNumber === '1'
                                    ? 'Base Chapter'
                                    : 'Previous'}
                            </h4>

                            <NextLink
                                href={`/stories/${storyId}/chapters/${chapter.parentChapter.slug || chapter.parentChapter._id}`}
                            >
                                <div className="group flex items-center gap-3 p-3 rounded-xl bg-white/5 border border-white/5 hover:bg-white/10 hover:border-amber-500/30 transition-all">
                                    <div className="h-8 w-8 rounded-full bg-black/40 flex items-center justify-center text-white/40 group-hover:text-amber-500 transition-colors">
                                        <ArrowLeft className="h-4 w-4" />
                                    </div>
                                    <div className="flex-1 min-w-0">
                                        <div className="text-xs font-medium text-white/80 group-hover:text-white truncate transition-colors">
                                            {chapter.parentChapter.title}
                                        </div>
                                        <div className="text-[10px] text-white/40">
                                            {chapter.parentChapter.chapterNumber === '1'
                                                ? 'Story Start'
                                                : 'Return to parent'}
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

                    {/* Next Options Header */}
                    <div className="flex items-center justify-between mb-4">
                        <div className="flex items-center gap-2">
                            <GitBranch className="h-4 w-4 text-amber-500" />
                            <h3 className="text-xs font-bold text-white/60 uppercase tracking-wider">
                                Next Options • {canonicalBranches.length} Official • {fanBranches.length} Fan
                            </h3>
                        </div>

                        {totalBranches > 2 && (
                            <button
                                onClick={() => setIsExpanded(!isExpanded)}
                                className="flex items-center gap-1 text-[10px] text-white/40 hover:text-white/60 transition-colors"
                            >
                                {isExpanded ? (
                                    <>
                                        <span>Show Less</span>
                                        <ChevronUp className="h-3 w-3" />
                                    </>
                                ) : (
                                    <>
                                        <span>Show All</span>
                                        <ChevronDown className="h-3 w-3" />
                                    </>
                                )}
                            </button>
                        )}
                    </div>
                </div>

                {/* Scrollable Branch List */}
                <div className="flex-1 overflow-y-auto pr-1 space-y-6">

                    {/* Canonical */}
                    {visibleCanonical.length > 0 && (
                        <div>
                            <h4 className="flex items-center justify-between text-[10px] font-bold text-amber-500/80 uppercase tracking-wider mb-3">
                                <span>Canonical Path</span>
                                <span className="text-white/40">
                                    {canonicalBranches.length}
                                </span>
                            </h4>

                            <div className="space-y-4">
                                {visibleCanonical.map((branch: any) => (
                                    <div
                                        key={branch._id}
                                        className="group cursor-pointer relative pl-4 border-l-2 border-amber-500/30 hover:border-amber-500 transition-colors"
                                        onClick={() =>
                                            (window.location.href = `/stories/${storyId}/chapters/${branch.slug || branch._id}`)
                                        }
                                    >
                                        <div className="flex items-start gap-2">
                                            <div className="text-sm font-medium text-white/80 group-hover:text-white transition-colors line-clamp-2 mb-1">
                                                {branch.title}
                                            </div>
                                            <span className="ml-auto text-[9px] px-2 py-0.5 rounded-full bg-amber-500/20 text-amber-400">
                                                Official
                                            </span>
                                        </div>
                                        <div className="flex items-center gap-2 text-[10px] text-white/40">
                                            <span>Ch {branch.chapterNumber}</span>
                                            <span>•</span>
                                            <span>{branch.author.displayName}</span>
                                        </div>
                                    </div>
                                ))}
                            </div>

                            {!isExpanded &&
                                canonicalBranches.length > visibleCanonical.length && (
                                    <div className="text-[10px] text-white/40 pl-4 mt-2">
                                        +{canonicalBranches.length - visibleCanonical.length} more canonical branches
                                    </div>
                                )}
                        </div>
                    )}

                    {/* Fan */}
                    {visibleFan.length > 0 && (
                        <div>
                            <h4 className="flex items-center justify-between text-[10px] font-bold text-purple-400/80 uppercase tracking-wider mb-3">
                                <span>Fan Extended</span>
                                <span className="text-white/40">
                                    {fanBranches.length}
                                </span>
                            </h4>

                            <div className="space-y-4">
                                {visibleFan.map((branch: any) => (
                                    <div
                                        key={branch._id}
                                        className="group cursor-pointer relative pl-4 border-l border-purple-400/20 hover:border-purple-400/50 transition-colors"
                                        onClick={() =>
                                            (window.location.href = `/stories/${storyId}/chapters/${branch.slug || branch._id}`)
                                        }
                                    >
                                        <div className="flex items-start gap-2">
                                            <div className="text-sm font-medium text-white/80 group-hover:text-white transition-colors line-clamp-2 mb-1">
                                                {branch.title}
                                            </div>
                                            <span className="ml-auto text-[9px] px-2 py-0.5 rounded-full bg-purple-500/20 text-purple-400">
                                                Fan
                                            </span>
                                        </div>
                                        <div className="flex items-center gap-2 text-[10px] text-white/40">
                                            <span>Ch {branch.chapterNumber}</span>
                                            <span>•</span>
                                            <span>{branch.author.displayName}</span>
                                        </div>
                                    </div>
                                ))}
                            </div>

                            {!isExpanded &&
                                fanBranches.length > visibleFan.length && (
                                    <div className="text-[10px] text-white/40 pl-4 mt-2">
                                        +{fanBranches.length - visibleFan.length} more fan extensions
                                    </div>
                                )}
                        </div>
                    )}

                </div>

                {/* CTA */}
                <div className="shrink-0 mt-6 pt-6 border-t border-white/5">
                    {user ? (
                        <Button
                            className="w-full bg-amber-500 hover:bg-amber-600 text-black font-bold h-10 text-xs tracking-wide uppercase"
                            onClick={() =>
                                (window.location.href = `/stories/${storyId}/contribute?from=${chapter._id}`)
                            }
                        >
                            Write Next Chapter
                        </Button>
                    ) : (
                        <Button
                            variant="outline"
                            className="w-full border-white/10 text-white/60 hover:text-white hover:bg-white/5 text-xs"
                        >
                            Login to Contribute
                        </Button>
                    )}
                </div>

            </div>

        </div>
    );
}

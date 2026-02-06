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
        likes: number;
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
    const isPendingChapter = chapter.branchType === 'pending' || chapter.branchType === 'rejected';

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
                    likes: stats.likes,
                    comments: chapter.stats?.comments || 0,
                    liked: stats.liked,
                    bookmarked: stats.bookmarked
                }}
                actions={actions}
            />

            {(canPromoteToCanon || promoted) && (
                <div className="bg-card/20 backdrop-blur-sm border border-border/60 rounded-2xl p-4">
                    <div className="text-[10px] font-bold text-muted-foreground uppercase tracking-wider mb-2">
                        Author Tools
                    </div>
                    <Button
                        onClick={handlePromoteToCanon}
                        className="w-full bg-primary/20 hover:bg-primary/30 text-primary border border-primary/30"
                        disabled={promoting || promoted}
                    >
                        {promoting ? 'Promoting...' : promoted ? 'Canonized' : 'Accept as Canon'}
                    </Button>
                    {promoted && (
                        <div className="mt-2 text-[11px] text-primary/80">
                            Chapter promoted to canon.
                        </div>
                    )}
                </div>
            )}

            {/* Navigation Block */}
            <div className="bg-card/20 backdrop-blur-sm border border-border/60 rounded-2xl p-6 flex flex-col max-h-[70vh]">

                {/* Header + Location */}
                <div className="shrink-0">
                    <div className="flex items-center gap-2 mb-6">
                        <GitBranch className="h-4 w-4 text-primary" />
                        <h3 className="text-xs font-bold text-muted-foreground uppercase tracking-wider">
                            Navigation
                        </h3>
                    </div>

                    {chapter.parentChapter ? (
                        <div className="mb-6 pb-6 border-b border-border/60">
                            <h4 className="text-[10px] font-bold text-muted-foreground uppercase tracking-wider mb-3">
                                {chapter.parentChapter.chapterNumber === '1'
                                    ? 'Base Chapter'
                                    : 'Previous'}
                            </h4>

                            <NextLink
                                href={`/stories/${storyId}/chapters/${chapter.parentChapter.slug || chapter.parentChapter._id}`}
                            >
                                <div className="group flex items-center gap-3 p-3 rounded-xl bg-card/60 border border-border/60 hover:bg-card hover:border-primary/30 transition-all">
                                    <div className="h-8 w-8 rounded-full bg-background/60 flex items-center justify-center text-muted-foreground group-hover:text-primary transition-colors">
                                        <ArrowLeft className="h-4 w-4" />
                                    </div>
                                    <div className="flex-1 min-w-0">
                                        <div className="text-xs font-medium text-foreground truncate transition-colors">
                                            {chapter.parentChapter.title}
                                        </div>
                                        <div className="text-[10px] text-muted-foreground">
                                            {chapter.parentChapter.chapterNumber === '1'
                                                ? 'Story Start'
                                                : 'Return to parent'}
                                        </div>
                                    </div>
                                </div>
                            </NextLink>
                        </div>
                    ) : (
                        <div className="mb-6 pb-6 border-b border-border/60">
                            <h4 className="text-[10px] font-bold text-muted-foreground uppercase tracking-wider mb-3">
                                Current Location
                            </h4>
                            <div className="group flex items-center gap-3 p-3 rounded-xl bg-primary/10 border border-primary/20 cursor-default">
                                <div className="h-8 w-8 rounded-full bg-primary/20 flex items-center justify-center text-primary">
                                    <GitBranch className="h-4 w-4" />
                                </div>
                                <div className="flex-1 min-w-0">
                                    <div className="text-xs font-medium text-primary truncate">
                                        Base Chapter
                                    </div>
                                    <div className="text-[10px] text-muted-foreground">
                                        Story Start
                                    </div>
                                </div>
                            </div>
                        </div>
                    )}

                    {!isPendingChapter && (
                        <div className="flex items-center justify-between mb-4">
                            <div className="flex items-center gap-2">
                                <GitBranch className="h-4 w-4 text-primary" />
                                <h3 className="text-xs font-bold text-muted-foreground uppercase tracking-wider">
                                    Next Options • {canonicalBranches.length} Official • {fanBranches.length} Fan
                                </h3>
                            </div>

                            {totalBranches > 2 && (
                                <button
                                    onClick={() => setIsExpanded(!isExpanded)}
                                    className="flex items-center gap-1 text-[10px] text-muted-foreground hover:text-foreground transition-colors"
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
                    )}
                </div>

                {/* Scrollable Branch List */}
                {!isPendingChapter && (
                    <div className="flex-1 overflow-y-auto pr-1 space-y-6">

                    {/* Canonical */}
                    {visibleCanonical.length > 0 && (
                        <div>
                            <h4 className="flex items-center justify-between text-[10px] font-bold text-primary/80 uppercase tracking-wider mb-3">
                                <span>Canonical Path</span>
                                <span className="text-muted-foreground">
                                    {canonicalBranches.length}
                                </span>
                            </h4>

                            <div className="space-y-4">
                                {visibleCanonical.map((branch: any) => (
                                    <div
                                        key={branch._id}
                                        className="group cursor-pointer relative pl-4 border-l-2 border-primary/30 hover:border-primary transition-colors"
                                        onClick={() =>
                                            (window.location.href = `/stories/${storyId}/chapters/${branch.slug || branch._id}`)
                                        }
                                    >
                                        <div className="flex items-start gap-2">
                                            <div className="text-sm font-medium text-foreground group-hover:text-foreground transition-colors line-clamp-2 mb-1">
                                                {branch.title}
                                            </div>
                                            <span className="ml-auto text-[9px] px-2 py-0.5 rounded-full bg-primary/20 text-primary">
                                                Official
                                            </span>
                                        </div>
                                        <div className="flex items-center gap-2 text-[10px] text-muted-foreground">
                                            <span>Ch {branch.chapterNumber}</span>
                                            <span>•</span>
                                            <span>{branch.author.displayName}</span>
                                        </div>
                                    </div>
                                ))}
                            </div>

                            {!isExpanded &&
                                canonicalBranches.length > visibleCanonical.length && (
                                    <div className="text-[10px] text-muted-foreground pl-4 mt-2">
                                        +{canonicalBranches.length - visibleCanonical.length} more canonical branches
                                    </div>
                                )}
                        </div>
                    )}

                    {/* Fan */}
                    {visibleFan.length > 0 && (
                        <div>
                            <h4 className="flex items-center justify-between text-[10px] font-bold text-[rgb(var(--accent-fan-rgb))] uppercase tracking-wider mb-3">
                                <span>Fan Extended</span>
                                <span className="text-muted-foreground">
                                    {fanBranches.length}
                                </span>
                            </h4>

                            <div className="space-y-4">
                                {visibleFan.map((branch: any) => (
                                    <div
                                        key={branch._id}
                                        className="group cursor-pointer relative pl-4 border-l border-border/60 hover:border-[rgb(var(--accent-fan-rgb)/0.6)] transition-colors"
                                        onClick={() =>
                                            (window.location.href = `/stories/${storyId}/chapters/${branch.slug || branch._id}`)
                                        }
                                    >
                                        <div className="flex items-start gap-2">
                                            <div className="text-sm font-medium text-foreground group-hover:text-foreground transition-colors line-clamp-2 mb-1">
                                                {branch.title}
                                            </div>
                                            <span className="ml-auto text-[9px] px-2 py-0.5 rounded-full bg-[rgb(var(--accent-fan-rgb)/0.15)] text-[rgb(var(--accent-fan-rgb))]">
                                                Fan
                                            </span>
                                        </div>
                                        <div className="flex items-center gap-2 text-[10px] text-muted-foreground">
                                            <span>Ch {branch.chapterNumber}</span>
                                            <span>•</span>
                                            <span>{branch.author.displayName}</span>
                                        </div>
                                    </div>
                                ))}
                            </div>

                            {!isExpanded &&
                                fanBranches.length > visibleFan.length && (
                                    <div className="text-[10px] text-muted-foreground pl-4 mt-2">
                                        +{fanBranches.length - visibleFan.length} more fan extensions
                                    </div>
                                )}
                        </div>
                    )}

                    </div>
                )}

                {/* CTA */}
                {!isPendingChapter && (
                    <div className="shrink-0 mt-6 pt-6 border-t border-border/60">
                        {user ? (
                            <Button
                                className="w-full bg-primary hover:bg-primary/90 text-primary-foreground font-bold h-10 text-xs tracking-wide uppercase"
                                onClick={() =>
                                    (window.location.href = `/stories/${storyId}/contribute?from=${chapter._id}`)
                                }
                            >
                                Write Next Chapter
                            </Button>
                        ) : (
                            <Button
                                asChild
                                variant="outline"
                                className="w-full border-border/60 text-muted-foreground hover:text-foreground hover:bg-card text-xs"
                            >
                                <NextLink href="/login">Login to Contribute</NextLink>
                            </Button>
                        )}
                    </div>
                )}

            </div>

        </div>
    );
}

'use client';

import { useState } from 'react';
import NextLink from 'next/link';
import { Button } from '@/components/ui/button';
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogFooter,
    DialogHeader,
    DialogTitle,
} from '@/components/ui/dialog';
import {
    GitBranch,
    ArrowLeft,
    ChevronDown,
    ChevronUp,
} from 'lucide-react';
import { ChapterActions, type ChapterActionHandlers, type ChapterActionStats } from './ChapterActions';
import { useChapterManagement } from '@/hooks/useChapterManagement';
import type { BranchSummary, ReaderChapter } from '@/lib/types';

interface ChapterSidebarProps {
    storyId: string;
    chapter: ReaderChapter;
    branches: BranchSummary[];
    user: { _id: string } | null;
    actions: ChapterActionHandlers;
    stats: Omit<ChapterActionStats, 'comments'>;
}

export function ChapterSidebar({
    storyId,
    chapter,
    branches,
    user,
    actions,
    stats
}: ChapterSidebarProps) {
    const {
        canonicalBranches,
        fanBranches,
        totalBranches,
        isPendingChapter,
        isArchivedChapter,
        canPromoteToCanon,
        canManageChapter,
        promoted,
        promoting,
        archiving,
        unarchiving,
        deleting,
        actionError,
        handleArchive,
        handleUnarchive,
        handleDelete,
        handlePromoteToCanon,
    } = useChapterManagement({ chapter, branches, user, storyPath: `/stories/${storyId}` });
    const [isExpanded, setIsExpanded] = useState(totalBranches <= 2);
    const [deleteOpen, setDeleteOpen] = useState(false);

    const visibleCanonical = isExpanded ? canonicalBranches : canonicalBranches.slice(0, 2);
    const remainingSlots = 2 - visibleCanonical.length;
    const visibleFan =
        isExpanded || remainingSlots <= 0
            ? fanBranches
            : fanBranches.slice(0, remainingSlots);

    return (
        <div className="sticky top-4 space-y-6 pb-20">

            {/* Desktop Actions Panel */}
            {!isArchivedChapter && (
                <ChapterActions
                    variant="desktop"
                    stats={{
                        likes: stats.likes,
                        comments: chapter.stats?.comments || 0,
                        liked: stats.liked,
                        bookmarked: stats.bookmarked,
                        likeBurst: stats.likeBurst,
                        bookmarkBurst: stats.bookmarkBurst,
                    }}
                    actions={actions}
                />
            )}
            {isArchivedChapter && (
                <div className="rounded-2xl border border-border bg-muted/30 p-4 text-xs text-muted-foreground">
                    This chapter is archived. Engagement is disabled.
                </div>
            )}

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
                            Episode made mainline.
                        </div>
                    )}
                </div>
            )}

            {canManageChapter && (
                <div className="bg-card/20 backdrop-blur-sm border border-border/60 rounded-2xl p-4 space-y-2">
                    <div className="text-[10px] font-bold text-muted-foreground uppercase tracking-wider">
                        Episode Tools
                    </div>
                    {isArchivedChapter ? (
                        <Button
                            onClick={handleUnarchive}
                            className="w-full bg-muted/40 hover:bg-muted/60 text-foreground border border-border"
                            disabled={unarchiving}
                        >
                            {unarchiving ? 'Unarchiving...' : 'Unarchive'}
                        </Button>
                    ) : (
                        <Button
                            onClick={handleArchive}
                            className="w-full bg-muted/40 hover:bg-muted/60 text-foreground border border-border"
                            disabled={archiving}
                        >
                            {archiving ? 'Archiving...' : 'Archive'}
                        </Button>
                    )}
                    {!chapter?.hasChildren && (
                        <>
                            <Button
                                onClick={() => setDeleteOpen(true)}
                                className="w-full bg-destructive/10 hover:bg-destructive/20 text-destructive border border-destructive/30"
                                disabled={deleting}
                            >
                                Delete
                            </Button>
                            <Dialog open={deleteOpen} onOpenChange={setDeleteOpen}>
                                <DialogContent>
                                    <DialogHeader>
                                        <DialogTitle>Delete Episode</DialogTitle>
                                        <DialogDescription>
                                            This will permanently delete the episode. This action cannot be undone.
                                        </DialogDescription>
                                    </DialogHeader>
                                    <DialogFooter>
                                        <Button
                                            variant="outline"
                                            onClick={() => setDeleteOpen(false)}
                                            disabled={deleting}
                                        >
                                            Cancel
                                        </Button>
                                        <Button
                                            className="bg-destructive/10 hover:bg-destructive/20 text-destructive border border-destructive/30"
                                            onClick={handleDelete}
                                            disabled={deleting}
                                        >
                                            {deleting ? 'Deleting...' : 'Delete'}
                                        </Button>
                                    </DialogFooter>
                                </DialogContent>
                            </Dialog>
                        </>
                    )}
                    {actionError && (
                        <div className="text-[11px] text-destructive bg-destructive/10 border border-destructive/20 rounded-md p-2">
                            {actionError}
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
                                    ? 'Base Episode'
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
                                        Base Episode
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
                                    Next Paths • {canonicalBranches.length} Mainline • {fanBranches.length} Alternate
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
                                    <span>Mainline Path</span>
                                    <span className="text-muted-foreground">
                                        {canonicalBranches.length}
                                    </span>
                                </h4>

                                <div className="space-y-4">
                                    {visibleCanonical.map((branch) => (
                                        <NextLink
                                            key={branch._id}
                                            href={`/stories/${storyId}/chapters/${branch.slug || branch._id}`}
                                            className="block"
                                        >
                                            <div className="group cursor-pointer relative pl-4 border-l-2 border-primary/30 hover:border-primary transition-colors">
                                                <div className="flex items-start gap-2">
                                                    <div className="text-sm font-medium text-foreground group-hover:text-foreground transition-colors line-clamp-2 mb-1">
                                                        {branch.title}
                                                    </div>
                                                    <span className="ml-auto text-[9px] px-2 py-0.5 rounded-full bg-primary/20 text-primary">
                                                        Official
                                                    </span>
                                                    {branch.isArchived && (
                                                        <span className="text-[9px] px-2 py-0.5 rounded-full bg-muted/40 text-muted-foreground border border-border">
                                                            Archived
                                                        </span>
                                                    )}
                                                </div>
                                                <div className="flex items-center gap-2 text-[10px] text-muted-foreground">
                                                    <span>Ep {branch.chapterNumber}</span>
                                                    <span>•</span>
                                                    <span>{branch.author.displayName}</span>
                                                </div>
                                            </div>
                                        </NextLink>
                                    ))}
                                </div>

                                {!isExpanded &&
                                    canonicalBranches.length > visibleCanonical.length && (
                                        <div className="text-[10px] text-muted-foreground pl-4 mt-2">
                                            +{canonicalBranches.length - visibleCanonical.length} more mainline paths
                                        </div>
                                    )}
                            </div>
                        )}

                        {/* Alternate */}
                        {visibleFan.length > 0 && (
                            <div>
                                <h4 className="flex items-center justify-between text-[10px] font-bold text-[rgb(var(--accent-fan-rgb))] uppercase tracking-wider mb-3">
                                    <span>Fan Extended</span>
                                    <span className="text-muted-foreground">
                                        {fanBranches.length}
                                    </span>
                                </h4>

                                <div className="space-y-4">
                                    {visibleFan.map((branch) => (
                                        <NextLink
                                            key={branch._id}
                                            href={`/stories/${storyId}/chapters/${branch.slug || branch._id}`}
                                            className="block"
                                        >
                                            <div className="group cursor-pointer relative pl-4 border-l border-border/60 hover:border-[rgb(var(--accent-fan-rgb)/0.6)] transition-colors">
                                                <div className="flex items-start gap-2">
                                                    <div className="text-sm font-medium text-foreground group-hover:text-foreground transition-colors line-clamp-2 mb-1">
                                                        {branch.title}
                                                    </div>
                                                    <span className="ml-auto text-[9px] px-2 py-0.5 rounded-full bg-[rgb(var(--accent-fan-rgb)/0.15)] text-[rgb(var(--accent-fan-rgb))]">
                                                        Alternate
                                                    </span>
                                                    {branch.isArchived && (
                                                        <span className="text-[9px] px-2 py-0.5 rounded-full bg-muted/40 text-muted-foreground border border-border">
                                                            Archived
                                                        </span>
                                                    )}
                                                </div>
                                                <div className="flex items-center gap-2 text-[10px] text-muted-foreground">
                                                    <span>Ep {branch.chapterNumber}</span>
                                                    <span>•</span>
                                                    <span>{branch.author.displayName}</span>
                                                </div>
                                            </div>
                                        </NextLink>
                                    ))}
                                </div>

                                {!isExpanded &&
                                    fanBranches.length > visibleFan.length && (
                                        <div className="text-[10px] text-muted-foreground pl-4 mt-2">
                                            +{fanBranches.length - visibleFan.length} more alternate paths
                                        </div>
                                    )}
                            </div>
                        )}

                    </div>
                )}

                {/* CTA */}
                {!isPendingChapter && !isArchivedChapter && (
                    <div className="shrink-0 mt-6 pt-6 border-t border-border/60">
                        {user ? (
                            <Button
                                asChild
                                className="w-full bg-primary hover:bg-primary/90 text-primary-foreground font-bold h-10 text-xs tracking-wide uppercase"
                            >
                                <NextLink href={`/stories/${storyId}/contribute?from=${chapter._id}`}>
                                    Write Next Episode
                                </NextLink>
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
                {!isPendingChapter && isArchivedChapter && (
                    <div className="shrink-0 mt-6 pt-6 border-t border-border/60 text-[11px] text-muted-foreground">
                        This episode is archived. New continuations are disabled.
                    </div>
                )}

            </div>

        </div>
    );
}

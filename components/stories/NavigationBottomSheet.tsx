'use client';

import { startTransition, useEffect, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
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
    X,
} from 'lucide-react';
import Link from 'next/link';

interface NavigationBottomSheetProps {
    isOpen: boolean;
    onClose: () => void;
    chapter: any;
    branches: any[];
    storySlug: string;
    user: any;
}

export function NavigationBottomSheet({
    isOpen,
    onClose,
    chapter,
    branches,
    storySlug,
    user
}: NavigationBottomSheetProps) {
    const router = useRouter();

    const authorLabel = chapter.author?.username || chapter.author?.displayName || 'Anonymous';

    const canonicalBranches = useMemo(
        () => branches.filter((b: any) => b.branchType === 'canonical'),
        [branches]
    );
    const fanBranches = useMemo(
        () => branches.filter((b: any) => b.branchType === 'fanfiction'),
        [branches]
    );

    const totalBranches = canonicalBranches.length + fanBranches.length;
    const isPendingChapter = chapter?.branchType === 'pending';
    const isArchivedChapter = chapter?.isArchived;

    const [isExpanded, setIsExpanded] = useState(totalBranches <= 2);
    const [promoting, setPromoting] = useState(false);
    const [promoted, setPromoted] = useState(false);

    const isStoryAuthor = user && chapter?.story?.author?._id
        ? user._id?.toString() === chapter.story.author._id.toString()
        : false;
    const isChapterAuthor = user && chapter?.author?._id
        ? user._id?.toString() === chapter.author._id.toString()
        : false;
    const canPromoteToCanon = isStoryAuthor && chapter?.branchType === 'fanfiction' && !promoted && !isArchivedChapter;
    const isRootChapter = !chapter?.parentChapter;
    const canManageChapter =
        !isRootChapter &&
        ((chapter?.branchType === 'canonical' && isStoryAuthor) ||
            (chapter?.branchType === 'fanfiction' && isChapterAuthor));

    const [archiving, setArchiving] = useState(false);
    const [unarchiving, setUnarchiving] = useState(false);
    const [deleting, setDeleting] = useState(false);
    const [deleteOpen, setDeleteOpen] = useState(false);
    const [actionError, setActionError] = useState<string | null>(null);

    if (!chapter) return null;

    const formatActionError = (message: string) => {
        if (message.includes('Parent chapter is archived')) {
            return 'You can’t unarchive this while its parent is archived.';
        }
        if (message.includes('Root chapters cannot be')) {
            return 'The first chapter cannot be archived or deleted.';
        }
        if (message.includes('Cannot delete a chapter that has children')) {
            return 'This chapter has children. Archive it instead of deleting.';
        }
        if (message.includes('Archived chapters must be unarchived before promotion')) {
            return 'Unarchive this episode before making it mainline.';
        }
        if (message.includes('Not authorized')) {
            return 'You don’t have permission to do that.';
        }
        return message;
    };

    const handleArchive = async () => {
        if (!canManageChapter || archiving) return;
        setArchiving(true);
        setActionError(null);
        try {
            const response = await fetch(`/api/chapters/${chapter._id}/archive`, {
                method: 'POST',
                credentials: 'include',
            });
            if (!response.ok) {
                const data = await response.json().catch(() => ({}));
                throw new Error(data.error || 'Failed to archive chapter');
            }
            startTransition(() => {
                router.refresh();
            });
        } catch (error) {
            const message = error instanceof Error ? error.message : 'Failed to archive chapter';
            setActionError(formatActionError(message));
        } finally {
            setArchiving(false);
        }
    };

    const handleUnarchive = async () => {
        if (!canManageChapter || unarchiving) return;
        setUnarchiving(true);
        setActionError(null);
        try {
            const response = await fetch(`/api/chapters/${chapter._id}/unarchive`, {
                method: 'POST',
                credentials: 'include',
            });
            if (!response.ok) {
                const data = await response.json().catch(() => ({}));
                throw new Error(data.error || 'Failed to unarchive chapter');
            }
            startTransition(() => {
                router.refresh();
            });
        } catch (error) {
            const message = error instanceof Error ? error.message : 'Failed to unarchive chapter';
            setActionError(formatActionError(message));
        } finally {
            setUnarchiving(false);
        }
    };

    const handleDelete = async () => {
        if (!canManageChapter || deleting) return;
        setDeleting(true);
        setActionError(null);
        try {
            const response = await fetch(`/api/chapters/${chapter._id}/delete`, {
                method: 'POST',
                credentials: 'include',
            });
            if (!response.ok) {
                const data = await response.json().catch(() => ({}));
                throw new Error(data.error || 'Failed to delete chapter');
            }
            onClose();
            startTransition(() => {
                router.push(`/stories/${storySlug}`);
                router.refresh();
            });
        } catch (error) {
            const message = error instanceof Error ? error.message : 'Failed to delete chapter';
            setActionError(formatActionError(message));
        } finally {
            setDeleting(false);
        }
    };

    const handlePromoteToCanon = async () => {
        if (!canPromoteToCanon || promoting) return;
        setPromoting(true);
        setActionError(null);
        try {
            const response = await fetch(`/api/chapters/${chapter._id}/promote`, {
                method: 'POST',
                credentials: 'include',
            });
            if (!response.ok) {
                const data = await response.json().catch(() => ({}));
                throw new Error(data.error || 'Failed to promote chapter');
            }
            setPromoted(true);
        } catch (error) {
            const message = error instanceof Error ? error.message : 'Failed to promote chapter';
            setActionError(formatActionError(message));
        } finally {
            setPromoting(false);
        }
    };

    // Prevent body scroll when sheet is open
    useEffect(() => {
        if (isOpen) {
            document.body.style.overflow = 'hidden';
        } else {
            document.body.style.overflow = 'unset';
        }
        return () => {
            document.body.style.overflow = 'unset';
        };
    }, [isOpen]);

    const visibleCanonical = isExpanded ? canonicalBranches : canonicalBranches.slice(0, 2);
    const remainingSlots = 2 - visibleCanonical.length;
    const visibleFan =
        isExpanded || remainingSlots <= 0
            ? fanBranches
            : fanBranches.slice(0, remainingSlots);

    return (
        <>
            {/* Backdrop */}
            <div
                className={`
          sm:hidden fixed inset-0 bg-black/60 backdrop-blur-sm transition-opacity duration-300 z-[90]
          ${isOpen ? 'opacity-100' : 'opacity-0 pointer-events-none'}
        `}
                onClick={onClose}
            />

            {/* Bottom Sheet */}
            <div
                className={`
          sm:hidden fixed left-0 right-0 bottom-0 bg-background border-t border-white/10 
          rounded-t-3xl shadow-2xl transition-transform duration-500 ease-sheet z-[100]
          max-h-[80vh] flex flex-col
          ${isOpen ? 'translate-y-0' : 'translate-y-full'}
        `}
            >
                {/* Handle Bar */}
                <div className="shrink-0 bg-background pt-3 pb-2 px-6 border-b border-white/5 rounded-t-3xl">
                    <div className="w-10 h-1 bg-white/20 rounded-full mx-auto mb-4" />
                    <div className="flex items-center justify-between">
                        <h3 className="text-sm font-bold text-white/80 uppercase tracking-wider flex items-center gap-2">
                            <GitBranch className="h-4 w-4 text-amber-500" />
                            Navigation
                        </h3>
                        <button
                            onClick={onClose}
                            className="h-8 w-8 flex items-center justify-center rounded-full hover:bg-white/10 transition-colors"
                            aria-label="Close navigation"
                        >
                            <X className="h-5 w-5 text-white/60" />
                        </button>
                    </div>
                </div>

                {/* Content */}
                <div className={`p-6 space-y-4 overflow-y-auto overscroll-contain flex-1 ${isOpen ? 'sheet-open' : ''}`}>
                    {(canPromoteToCanon || promoted) && (
                        <div className="bg-white/[0.03] border border-amber-500/20 rounded-2xl p-4">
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
                                    Episode made mainline.
                                </div>
                            )}
                        </div>
                    )}

                    {canManageChapter && (
                        <div className="bg-white/[0.03] border border-white/10 rounded-2xl p-4 space-y-2">
                            <div className="text-[10px] font-bold text-white/40 uppercase tracking-wider">
                                Episode Tools
                            </div>
                            {isArchivedChapter ? (
                                <Button
                                    onClick={handleUnarchive}
                                    className="w-full bg-white/10 hover:bg-white/20 text-white border border-white/10"
                                    disabled={unarchiving}
                                >
                                    {unarchiving ? 'Unarchiving...' : 'Unarchive'}
                                </Button>
                            ) : (
                                <Button
                                    onClick={handleArchive}
                                    className="w-full bg-white/10 hover:bg-white/20 text-white border border-white/10"
                                    disabled={archiving}
                                >
                                    {archiving ? 'Archiving...' : 'Archive'}
                                </Button>
                            )}
                            {!chapter?.hasChildren && (
                                <>
                                    <Button
                                        onClick={() => setDeleteOpen(true)}
                                        className="w-full bg-red-500/10 hover:bg-red-500/20 text-red-300 border border-red-500/30"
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
                                                    className="bg-red-500/10 hover:bg-red-500/20 text-red-300 border border-red-500/30"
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
                                <div className="text-[11px] text-red-300 bg-red-500/10 border border-red-500/20 rounded-md p-2">
                                    {actionError}
                                </div>
                            )}
                        </div>
                    )}

                    {/* Chapter Indicator */}
                    <div className="flex items-center gap-2 flex-wrap">
                        <Badge
                            variant="outline"
                            className="border-white/10 text-white/60 bg-white/5 px-2.5 py-1 text-[10px] font-bold uppercase tracking-wide"
                        >
                            Ep {chapter.chapterNumber} • {authorLabel}
                        </Badge>

                        {chapter.isArchived && (
                            <Badge
                                variant="outline"
                                className="border-border text-muted-foreground bg-muted/30 px-2.5 py-1 text-[10px] font-bold uppercase tracking-wide"
                            >
                                Archived
                            </Badge>
                        )}
                        {!chapter.parentChapter && (
                            <Badge
                                variant="outline"
                                className="border-amber-500/30 text-amber-500 bg-amber-500/10 px-2.5 py-1 text-[10px] font-bold uppercase tracking-wide"
                            >
                                <GitBranch className="h-2.5 w-2.5 mr-1 inline" />
                                Story Start
                            </Badge>
                        )}
                    </div>

                    {/* Parent Navigation */}
                    {chapter.parentChapter && (
                        <Link
                            href={`/stories/${storySlug}/chapters/${chapter.parentChapter.slug || chapter.parentChapter._id}`}
                            className="block"
                            onClick={onClose}
                        >
                            <div className="flex items-center gap-2.5 p-3 rounded-xl bg-white/[0.03] border border-white/5 hover:bg-white/[0.06] hover:border-amber-500/30 transition-all active:scale-[0.98]">
                                <div className="h-9 w-9 rounded-full bg-black/40 flex items-center justify-center text-white/60 flex-shrink-0">
                                    <ArrowLeft className="h-4 w-4" />
                                </div>
                                <div className="flex-1 min-w-0">
                                    <div className="text-sm font-medium text-white/80 truncate">
                                        {chapter.parentChapter.title}
                                    </div>
                                    <div className="text-[10px] text-white/40">
                                        Ep {chapter.parentChapter.chapterNumber} •{' '}
                                        {chapter.parentChapter.chapterNumber === '1'
                                            ? 'Story Start'
                                            : 'Previous'}
                                    </div>
                                </div>
                            </div>
                        </Link>
                    )}

                    {/* Next Options */}
                    {!isPendingChapter && totalBranches > 0 && (
                        <div className="space-y-3">

                            {/* Header */}
                            <div className="flex items-center justify-between">
                                <div className="flex items-center gap-1.5">
                                    <GitBranch className="h-3.5 w-3.5 text-amber-500" />
                                    <h4 className="text-[10px] font-bold text-white/60 uppercase tracking-wider">
                                        Next Paths • {canonicalBranches.length} Mainline • {fanBranches.length} Alternate
                                    </h4>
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

                            {/* Canonical Branches */}
                            {visibleCanonical.length > 0 && (
                                <div className="space-y-2">
                                    <h5 className="flex items-center justify-between text-[9px] font-bold text-amber-400/80 uppercase tracking-wider">
                                        <span>Mainline Path</span>
                                        <span className="text-white/40">
                                            {canonicalBranches.length}
                                        </span>
                                    </h5>

                                    {visibleCanonical.map((branch: any) => (
                                        <Link
                                            key={branch._id}
                                            href={`/stories/${storySlug}/chapters/${branch.slug || branch._id}`}
                                            className="block"
                                            onClick={onClose}
                                        >
                                            <div className="relative pl-3 border-l-2 border-amber-500/30 hover:border-amber-500 transition-all active:scale-[0.98] py-2.5">
                                                <div className="flex items-start gap-2">
                                                    <div className="text-sm font-medium text-white/80 line-clamp-2 mb-1">
                                                        {branch.title}
                                                    </div>
                                                    <span className="ml-auto text-[9px] px-2 py-0.5 rounded-full bg-amber-500/20 text-amber-400">
                                                        Official
                                                    </span>
                                                    {branch.isArchived && (
                                                        <span className="text-[9px] px-2 py-0.5 rounded-full bg-white/10 text-white/50 border border-white/10">
                                                            Archived
                                                        </span>
                                                    )}
                                                </div>
                                                <div className="flex items-center gap-1.5 text-[10px] text-white/40">
                                                    <span>Ep {branch.chapterNumber}</span>
                                                    <span>•</span>
                                                    <span className="truncate">
                                                        {branch.author.displayName}
                                                    </span>
                                                </div>
                                            </div>
                                        </Link>
                                    ))}

                                    {!isExpanded &&
                                        canonicalBranches.length > visibleCanonical.length && (
                                            <div className="text-[10px] text-white/40 pl-3">
                                                +{canonicalBranches.length - visibleCanonical.length} more mainline paths
                                            </div>
                                        )}
                                </div>
                            )}

                            {/* Alternate Branches */}
                            {visibleFan.length > 0 && (
                                <div className="space-y-2">
                                    <h5 className="flex items-center justify-between text-[9px] font-bold text-purple-400/80 uppercase tracking-wider">
                                        <span>Fan Extended</span>
                                        <span className="text-white/40">
                                            {fanBranches.length}
                                        </span>
                                    </h5>

                                    {visibleFan.map((branch: any) => (
                                        <Link
                                            key={branch._id}
                                            href={`/stories/${storySlug}/chapters/${branch.slug || branch._id}`}
                                            className="block"
                                            onClick={onClose}
                                        >
                                            <div className="relative pl-3 border-l border-purple-400/30 hover:border-purple-400/60 transition-all active:scale-[0.98] py-2.5">
                                                <div className="flex items-start gap-2">
                                                    <div className="text-sm font-medium text-white/80 line-clamp-2 mb-1">
                                                        {branch.title}
                                                    </div>
                                                    <span className="ml-auto text-[9px] px-2 py-0.5 rounded-full bg-purple-500/20 text-purple-400">
                                                        Alternate
                                                    </span>
                                                    {branch.isArchived && (
                                                        <span className="text-[9px] px-2 py-0.5 rounded-full bg-white/10 text-white/50 border border-white/10">
                                                            Archived
                                                        </span>
                                                    )}
                                                </div>
                                                <div className="flex items-center gap-1.5 text-[10px] text-white/40">
                                                    <span>Ep {branch.chapterNumber}</span>
                                                    <span>•</span>
                                                    <span className="truncate">
                                                        {branch.author.displayName}
                                                    </span>
                                                </div>
                                            </div>
                                        </Link>
                                    ))}

                                    {!isExpanded &&
                                        fanBranches.length > visibleFan.length && (
                                            <div className="text-[10px] text-white/40 pl-3">
                                                +{fanBranches.length - visibleFan.length} more alternate paths
                                            </div>
                                        )}
                                </div>
                            )}
                        </div>
                    )}

                    {/* No continuation message */}
                    {!isPendingChapter && totalBranches === 0 && (
                        <div className="text-center py-6 px-4 bg-white/[0.02] rounded-xl border border-white/5">
                            <div className="text-sm text-white/40 mb-2">
                                No continuation yet
                            </div>
                            <div className="text-[10px] text-white/30">
                                Be the first to write the next chapter
                            </div>
                        </div>
                    )}

                    {/* Continue CTA */}
                    {!isPendingChapter && !isArchivedChapter && (
                        <div className="pt-2 pb-2">
                            {user ? (
                                <Button
                                    asChild
                                    className="w-full bg-amber-500 hover:bg-amber-600 text-black font-bold h-11 text-sm tracking-wide uppercase active:scale-[0.98] transition-transform"
                                >
                                    <Link href={`/stories/${storySlug}/contribute?from=${chapter._id}`} onClick={onClose}>
                                        <GitBranch className="h-4 w-4 mr-2" />
                                        Write Next Episode
                                    </Link>
                                </Button>
                            ) : (
                                <Button
                                    asChild
                                    variant="outline"
                                    className="w-full border-white/10 text-white/60 hover:text-white hover:bg-white/5 h-11 text-sm"
                                >
                                    <Link href="/login" onClick={onClose}>
                                        Login to Contribute
                                    </Link>
                                </Button>
                            )}
                        </div>
                    )}
                    {!isPendingChapter && isArchivedChapter && (
                        <div className="pt-2 pb-2 text-[11px] text-white/40">
                            This episode is archived. New continuations are disabled.
                        </div>
                    )}
                </div>
            </div>
        </>
    );
}

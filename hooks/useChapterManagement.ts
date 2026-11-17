'use client';

import { startTransition, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { apiFetch, errorMessage } from '@/lib/client/api';
import { sameId } from '@/lib/utils/ids';
import type { BranchSummary, ReaderChapter } from '@/lib/types';

type Action = 'archive' | 'unarchive' | 'delete' | 'promote';

const FALLBACK: Record<Action, string> = {
    archive: 'Failed to archive chapter',
    unarchive: 'Failed to unarchive chapter',
    delete: 'Failed to delete chapter',
    promote: 'Failed to promote chapter',
};

/** Server messages rewritten for readers. */
function friendlyError(message: string): string {
    if (message.includes('Parent chapter is archived')) return 'You can’t unarchive this while its parent is archived.';
    if (message.includes('Root chapters cannot be')) return 'The first chapter cannot be archived or deleted.';
    if (message.includes('Cannot delete a chapter that has children'))
        return 'This chapter has children. Archive it instead of deleting.';
    if (message.includes('Archived chapters must be unarchived before promotion'))
        return 'Unarchive this episode before making it mainline.';
    if (message.includes('Not authorized')) return 'You don’t have permission to do that.';
    return message;
}

/**
 * The chapter navigation state and author tools shared by the desktop sidebar
 * and the mobile sheet: branch lists, permissions, and archive / unarchive /
 * delete / promote with their pending flags and a readable error.
 *
 * `storyPath` is where a deleted chapter's reader is sent; `onDeleted` runs first.
 */
export function useChapterManagement(params: {
    chapter: ReaderChapter;
    branches: BranchSummary[];
    user?: { _id: string } | null;
    storyPath: string;
    onDeleted?: () => void;
}) {
    const { chapter, branches, user, storyPath, onDeleted } = params;
    const router = useRouter();

    const canonicalBranches = useMemo(() => branches.filter((b) => b.branchType === 'canonical'), [branches]);
    const fanBranches = useMemo(() => branches.filter((b) => b.branchType === 'fanfiction'), [branches]);

    const [pending, setPending] = useState<Action | null>(null);
    const [promoted, setPromoted] = useState(false);
    const [actionError, setActionError] = useState<string | null>(null);

    const isStoryAuthor = !!user && sameId(user._id, chapter.story?.author?._id);
    const isChapterAuthor = !!user && sameId(user._id, chapter.author?._id);
    const isPendingChapter = chapter.branchType === 'pending';
    const isArchivedChapter = !!chapter.isArchived;
    const canPromoteToCanon = isStoryAuthor && chapter.branchType === 'fanfiction' && !promoted && !isArchivedChapter;
    // Canonical chapters are managed by the story author, fan-fiction by its own author; the root by nobody.
    const canManageChapter =
        !!chapter.parentChapter &&
        ((chapter.branchType === 'canonical' && isStoryAuthor) ||
            (chapter.branchType === 'fanfiction' && isChapterAuthor));

    const run = async (action: Action) => {
        const allowed = action === 'promote' ? canPromoteToCanon : canManageChapter;
        if (!allowed || pending) return;
        setPending(action);
        setActionError(null);
        try {
            await apiFetch(`/api/chapters/${chapter._id}/${action}`, { method: 'POST' });
            if (action === 'promote') {
                setPromoted(true);
            } else if (action === 'delete') {
                onDeleted?.();
                startTransition(() => {
                    router.push(storyPath);
                    router.refresh();
                });
            } else {
                startTransition(() => router.refresh());
            }
        } catch (error) {
            setActionError(friendlyError(errorMessage(error, FALLBACK[action])));
        } finally {
            setPending(null);
        }
    };

    return {
        canonicalBranches,
        fanBranches,
        totalBranches: canonicalBranches.length + fanBranches.length,
        isPendingChapter,
        isArchivedChapter,
        canPromoteToCanon,
        canManageChapter,
        promoted,
        actionError,
        archiving: pending === 'archive',
        unarchiving: pending === 'unarchive',
        deleting: pending === 'delete',
        promoting: pending === 'promote',
        handleArchive: () => run('archive'),
        handleUnarchive: () => run('unarchive'),
        handleDelete: () => run('delete'),
        handlePromoteToCanon: () => run('promote'),
    };
}

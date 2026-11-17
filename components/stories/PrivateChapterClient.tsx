'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useAuth } from '@/lib/contexts/AuthContext';
import { MainLayout } from '@/components/layout/MainLayout';
import { ChapterContentClient } from './ChapterContentClient';
import { ChapterSidebarClient } from './ChapterSidebarClient';
import type { BranchSummary, ReaderChapter } from '@/lib/types';
import { apiFetch } from '@/lib/client/api';

type LoadState =
    | { status: 'loading' }
    | { status: 'missing' }
    | { status: 'ready'; chapter: ReaderChapter; branches: BranchSummary[] };

const dateLabel = (value?: string) =>
    value
        ? new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric', year: 'numeric', timeZone: 'UTC' }).format(
              new Date(value),
          )
        : '';

/**
 * The chapter page is cached and identical for everyone, so it can only hold
 * public chapters. Pending submissions and archived chapters are visible to
 * their author (and the story author) only; for those the chapter route returns
 * a 404 and its not-found page (not-found.tsx) renders this, which asks the API
 * as the signed-in user.
 */
export function PrivateChapterClient({ storySlug, chapterSlug }: { storySlug: string; chapterSlug: string }) {
    const { user, loading: authLoading } = useAuth();
    const [state, setState] = useState<LoadState>({ status: 'loading' });

    useEffect(() => {
        if (authLoading) return;
        if (!user) {
            setState({ status: 'missing' });
            return;
        }

        let cancelled = false;
        apiFetch<{ chapter?: ReaderChapter; children?: BranchSummary[] }>(
            `/api/chapters/${encodeURIComponent(chapterSlug)}?story=${encodeURIComponent(storySlug)}`,
            { cache: 'no-store' },
        )
            .then((data) => {
                if (cancelled) return;
                if (!data?.chapter) {
                    setState({ status: 'missing' });
                    return;
                }
                setState({
                    status: 'ready',
                    chapter: { ...data.chapter, createdAtLabel: dateLabel(data.chapter.createdAt) },
                    branches: data.children || [],
                });
            })
            .catch(() => !cancelled && setState({ status: 'missing' }));

        return () => {
            cancelled = true;
        };
    }, [authLoading, user, storySlug, chapterSlug]);

    if (state.status === 'loading') {
        return <div className="p-8 text-center text-muted-foreground animate-pulse">Loading episode…</div>;
    }

    if (state.status === 'missing') {
        return (
            <div className="flex flex-col items-center justify-center py-24 px-6 text-center space-y-4">
                <h1 className="text-2xl font-bold text-foreground">Episode not found</h1>
                <p className="text-muted-foreground">It may have been removed, or it is not published yet.</p>
                <Link href={`/stories/${storySlug}`} className="text-primary font-semibold hover:underline">
                    Back to the story
                </Link>
            </div>
        );
    }

    return (
        <MainLayout
            rightSidebar={
                <ChapterSidebarClient storyId={storySlug} chapter={state.chapter} branches={state.branches} />
            }
        >
            <div className="container mx-auto px-2 sm:px-4 py-4 sm:py-8">
                <ChapterContentClient chapter={state.chapter} branches={state.branches} storySlug={storySlug} />
            </div>
        </MainLayout>
    );
}

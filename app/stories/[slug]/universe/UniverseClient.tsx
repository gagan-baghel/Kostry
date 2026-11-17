'use client';

import { useState, useEffect, useMemo, useRef } from 'react';
import { useParams, useSearchParams, useRouter } from 'next/navigation';
import { MainLayout } from '@/components/layout/MainLayout';
import { Button } from '@/components/ui/button';
import { UniverseSkeleton } from '@/components/skeletons/UniverseSkeleton';
import { GitBranch, ArrowLeft } from 'lucide-react';
import Link from 'next/link';
import { cn } from '@/lib/utils';
import { useAuth } from '@/lib/contexts/AuthContext';
import type { Author } from '@/lib/types';
import { apiFetch } from '@/lib/client/api';
import { LocalDate } from '@/components/ui/local-date';

interface Chapter {
    _id: string;
    chapterNumber: string;
    baseChapterNumber?: number;
    title: string;
    slug?: string;
    branchType: 'canonical' | 'fanfiction' | 'pending';
    author: Pick<Author, 'username' | 'displayName'>;
    parentChapter?: string | null;
    isArchived?: boolean;
    createdAt: string;
}

interface UniverseStats {
    total: number;
    canonical: number;
    fanfiction: number;
    pending: number;
}

const BRANCH_TYPE_CONFIG = {
    canonical: {
        label: 'Mainline',
        color: 'text-primary',
        bgColor: 'bg-primary/10',
        borderColor: 'border-primary/20',
        icon: '✓',
    },
    fanfiction: {
        label: 'Alternate',
        color: 'text-purple-400',
        bgColor: 'bg-purple-500/10',
        borderColor: 'border-purple-500/20',
        icon: '★',
    },
    pending: {
        label: 'Pending',
        color: 'text-amber-400',
        bgColor: 'bg-amber-500/10',
        borderColor: 'border-amber-500/20',
        icon: '⏳',
    },
};

interface UniverseClientProps {
    /**
     * Publicly visible chapters, resolved on the server.
     *
     * When present the map renders from it straight away, so the server HTML
     * carries the real branch map for readers and crawlers instead of a
     * skeleton. Signed-in readers then fetch their own view, which adds their
     * pending and archived chapters; signed-out readers never fetch.
     *
     * Optional because a story with no public data (a draft) has nothing to
     * pass; the component then fetches as the signed-in user.
     */
    initialChapters?: Chapter[];
    initialStats?: UniverseStats;
}

export default function UniverseClient({ initialChapters, initialStats }: UniverseClientProps = {}) {
    const params = useParams();
    const searchParams = useSearchParams();
    const router = useRouter();
    const storySlug = params.slug as string;
    const focusChapterId = searchParams.get('focus');

    const [chapters, setChapters] = useState<Chapter[]>(initialChapters ?? []);
    const [stats, setStats] = useState<UniverseStats | null>(initialStats ?? null);
    const [loading, setLoading] = useState(!initialChapters);
    const [activeFilter, setActiveFilter] = useState<string>('all');
    const [currentNodeId, setCurrentNodeId] = useState<string | null>(null);
    const hasAppliedFocus = useRef(false);

    const { user } = useAuth();
    const viewerId = user?._id;

    useEffect(() => {
        // The server-rendered map is the public set. A signed-in reader also
        // sees their own pending and archived chapters (the only way back to an
        // archived one), which only the API returns, so fetch once we know who
        // they are. Signed-out readers keep the server data.
        if (initialChapters && !viewerId) return;
        fetchUniverseData();
    }, [storySlug, initialChapters, viewerId]);

    const fetchUniverseData = async () => {
        try {
            const data = await apiFetch<{ chapters: Chapter[]; stats: UniverseStats }>(
                `/api/stories/${storySlug}/universe`,
            );
            setChapters(data.chapters);
            setStats(data.stats);
        } catch (error) {
            console.error('Failed to fetch universe data:', error);
        } finally {
            setLoading(false);
        }
    };

    // Filter chapters based on active filter
    const filteredChapters = useMemo(() => {
        if (activeFilter === 'all') return chapters;
        return chapters.filter((ch) => ch.branchType === activeFilter);
    }, [chapters, activeFilter]);

    const chapterById = useMemo(() => {
        const map = new Map<string, Chapter>();
        for (const chapter of filteredChapters) {
            map.set(chapter._id, chapter);
        }
        return map;
    }, [filteredChapters]);

    const childrenByParent = useMemo(() => {
        const groups = new Map<string | null, Chapter[]>();
        for (const chapter of filteredChapters) {
            const parentId = chapter.parentChapter || null;
            const list = groups.get(parentId) || [];
            list.push(chapter);
            groups.set(parentId, list);
        }
        for (const [, list] of groups) {
            list.sort((a, b) => {
                if (a.branchType !== b.branchType) {
                    return a.branchType === 'canonical' ? -1 : 1;
                }
                return new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime();
            });
        }
        return groups;
    }, [filteredChapters]);

    useEffect(() => {
        if (!focusChapterId || hasAppliedFocus.current || chapters.length === 0) return;
        const target = chapters.find((chapter) => chapter._id === focusChapterId);
        if (!target) return;
        hasAppliedFocus.current = true;
        setActiveFilter('all');
        setCurrentNodeId(target.parentChapter || target._id);
    }, [chapters, focusChapterId]);

    useEffect(() => {
        if (currentNodeId !== null) return;
        const rootChildren = childrenByParent.get(null) || [];
        if (rootChildren.length > 0) {
            setCurrentNodeId(rootChildren[0]._id);
        }
    }, [childrenByParent, currentNodeId]);

    if (loading) {
        return (
            <MainLayout>
                <UniverseSkeleton />
            </MainLayout>
        );
    }

    const rootChapter = (childrenByParent.get(null) || [])[0] || null;

    return (
        <MainLayout>
            <div className="flex flex-col min-h-screen pb-20 sm:pb-0">
                {/* Sticky Header */}
                <header className="sticky top-0 z-[70] bg-background/80 backdrop-blur-md border-b border-border flex items-center px-3 sm:px-4 py-2 gap-3 sm:gap-8">
                    <Button
                        variant="ghost"
                        size="icon"
                        className="rounded-full h-8 w-8 sm:h-9 sm:w-9"
                        onClick={() => router.back()}
                        aria-label="Go back"
                    >
                        <ArrowLeft className="h-4 w-4 sm:h-5 sm:w-5" />
                    </Button>
                    <div className="flex-1">
                        <h1 className="text-base sm:text-lg font-bold text-foreground leading-tight flex items-center gap-1.5 sm:gap-2">
                            <GitBranch className="h-3.5 w-3.5 sm:h-4 sm:w-4 text-primary" />
                            <span className="truncate">Story Map</span>
                        </h1>
                        <p className="text-[10px] sm:text-xs text-muted-foreground">
                            {stats?.total || 0} total episodes
                        </p>
                    </div>
                </header>

                {/* Stats Bar */}
                {stats && (
                    <div className="border-b border-border bg-card/30 px-2 sm:px-4 py-2 sm:py-3">
                        <div className="flex gap-2 sm:gap-4 text-xs sm:text-sm overflow-x-auto no-scrollbar">
                            <button
                                onClick={() => setActiveFilter('all')}
                                className={cn(
                                    'px-2 sm:px-3 py-1 sm:py-1.5 rounded-full font-bold transition-[background-color,color,scale] duration-300 ease-spring active:scale-95 whitespace-nowrap text-[10px] sm:text-sm',
                                    activeFilter === 'all'
                                        ? 'bg-primary text-primary-foreground'
                                        : 'bg-card border border-border text-muted-foreground hover:text-foreground',
                                )}
                            >
                                All ({stats.total})
                            </button>
                            {stats.canonical > 0 && (
                                <button
                                    onClick={() => setActiveFilter('canonical')}
                                    className={cn(
                                        'px-2 sm:px-3 py-1 sm:py-1.5 rounded-full font-bold transition-[background-color,color,scale] duration-300 ease-spring active:scale-95 whitespace-nowrap text-[10px] sm:text-sm',
                                        activeFilter === 'canonical'
                                            ? 'bg-primary text-primary-foreground'
                                            : 'bg-card border border-border text-muted-foreground hover:text-foreground',
                                    )}
                                >
                                    ✓ Mainline ({stats.canonical})
                                </button>
                            )}
                            {stats.fanfiction > 0 && (
                                <button
                                    onClick={() => setActiveFilter('fanfiction')}
                                    className={cn(
                                        'px-2 sm:px-3 py-1 sm:py-1.5 rounded-full font-bold transition-[background-color,color,scale] duration-300 ease-spring active:scale-95 whitespace-nowrap text-[10px] sm:text-sm',
                                        activeFilter === 'fanfiction'
                                            ? 'bg-purple-500 text-white'
                                            : 'bg-card border border-border text-muted-foreground hover:text-foreground',
                                    )}
                                >
                                    ★ Alternate ({stats.fanfiction})
                                </button>
                            )}
                            {stats.pending > 0 && (
                                <button
                                    onClick={() => setActiveFilter('pending')}
                                    className={cn(
                                        'px-2 sm:px-3 py-1 sm:py-1.5 rounded-full font-bold transition-[background-color,color,scale] duration-300 ease-spring active:scale-95 whitespace-nowrap text-[10px] sm:text-sm',
                                        activeFilter === 'pending'
                                            ? 'bg-amber-500 text-white'
                                            : 'bg-card border border-border text-muted-foreground hover:text-foreground',
                                    )}
                                >
                                    ⏳ Pending ({stats.pending})
                                </button>
                            )}
                        </div>
                    </div>
                )}

                {/* Step-by-Step Path Navigator */}
                <div className="flex-1 overflow-auto p-2 sm:p-6 md:p-8">
                    <div className="rounded-2xl border border-border bg-card/30 p-3 sm:p-6">
                        {/* Keyed by node: moving through the map re-grows the path from here. */}
                        <div className="relative" key={currentNodeId ?? 'root'}>
                            <div className="absolute left-3 sm:left-6 top-3 sm:top-4 bottom-3 sm:bottom-4 w-0.5 bg-gradient-to-b from-primary/70 via-border to-border origin-top animate-[grow-y_0.9s_var(--ease-out-expo)_backwards]" />
                            <div className="flex items-start gap-3 sm:gap-6">
                                <div className="relative">
                                    <span
                                        aria-hidden="true"
                                        className="absolute inset-0 rounded-full border-2 border-primary animate-ripple [animation-delay:0.5s]"
                                    />
                                    <div className="relative h-10 w-10 sm:h-14 sm:w-14 rounded-full border-2 border-primary bg-background text-primary font-black flex items-center justify-center text-[11px] sm:text-base shadow-[0_0_24px_-4px_rgb(255_107_53/0.6)] animate-[pop_0.7s_var(--ease-bounce)_backwards]">
                                        {currentNodeId ? chapterById.get(currentNodeId)?.chapterNumber || 'R' : 'R'}
                                    </div>
                                </div>
                                <div className="flex-1">
                                    <div className="flex items-center justify-between mb-2 sm:mb-3">
                                        <div className="animate-rise [animation-delay:100ms]">
                                            <h2 className="text-base sm:text-lg font-black text-foreground">
                                                {currentNodeId
                                                    ? chapterById.get(currentNodeId)?.title ||
                                                      `Episode ${chapterById.get(currentNodeId)?.chapterNumber}`
                                                    : 'Root'}
                                            </h2>
                                            <p className="text-[10px] sm:text-xs text-muted-foreground">
                                                {currentNodeId
                                                    ? `Ep. ${chapterById.get(currentNodeId)?.chapterNumber}`
                                                    : 'Start of Story'}
                                            </p>
                                        </div>
                                        <div className="flex items-center gap-2 sm:gap-3">
                                            {rootChapter && (
                                                <Link
                                                    href={`/stories/${storySlug}/chapters/${rootChapter.slug || rootChapter._id}`}
                                                    className="text-xs font-bold text-primary hover:text-primary/80"
                                                >
                                                    Open first episode
                                                </Link>
                                            )}
                                            {currentNodeId && chapterById.get(currentNodeId)?.parentChapter && (
                                                <button
                                                    onClick={() =>
                                                        setCurrentNodeId(
                                                            chapterById.get(currentNodeId)?.parentChapter || null,
                                                        )
                                                    }
                                                    className="text-xs font-bold text-muted-foreground hover:text-foreground"
                                                >
                                                    Back to parent
                                                </button>
                                            )}
                                        </div>
                                    </div>

                                    <div className="space-y-2 sm:space-y-3 transition-all duration-300">
                                        {(childrenByParent.get(currentNodeId) || []).map((chapter, index) => {
                                            const config = BRANCH_TYPE_CONFIG[chapter.branchType];
                                            const isFocused = focusChapterId === chapter._id;
                                            return (
                                                <button
                                                    key={chapter._id}
                                                    onClick={() => setCurrentNodeId(chapter._id)}
                                                    style={{ '--i': index + 2 } as React.CSSProperties}
                                                    className={cn(
                                                        'stagger-item from-left w-full text-left rounded-xl border p-2.5 sm:p-4 transition-[translate,box-shadow,scale] duration-500 ease-spring hover:shadow-md hover:-translate-y-0.5 active:scale-[0.98]',
                                                        config.bgColor,
                                                        config.borderColor,
                                                        isFocused && 'ring-2 ring-primary',
                                                    )}
                                                >
                                                    <div className="flex items-center gap-2 mb-2 flex-wrap">
                                                        <span
                                                            className={cn(
                                                                'px-2 py-0.5 rounded text-[9px] uppercase tracking-wider font-bold border',
                                                                config.bgColor,
                                                                config.color,
                                                                config.borderColor,
                                                            )}
                                                        >
                                                            {config.icon} Ep. {chapter.chapterNumber}
                                                        </span>
                                                        <span className={cn('text-[9px] font-bold', config.color)}>
                                                            {config.label}
                                                        </span>
                                                        {chapter.isArchived && (
                                                            <span className="text-[9px] font-bold text-muted-foreground bg-muted/40 border border-border rounded px-2 py-0.5">
                                                                Archived
                                                            </span>
                                                        )}
                                                        <span className="text-[9px] text-muted-foreground">
                                                            <LocalDate value={chapter.createdAt} />
                                                        </span>
                                                    </div>
                                                    <div className="flex items-start justify-between gap-3">
                                                        <div className="min-w-0">
                                                            <div className="text-sm font-bold text-foreground line-clamp-2">
                                                                {chapter.title}
                                                            </div>
                                                            <div className="text-[10px] text-muted-foreground mt-1 truncate">
                                                                by {chapter.author?.displayName || 'Unknown'}
                                                            </div>
                                                        </div>
                                                        <Link
                                                            href={`/stories/${storySlug}/chapters/${chapter.slug || chapter._id}`}
                                                            onClick={(e) => e.stopPropagation()}
                                                            className="text-[10px] font-bold text-primary hover:text-primary/80 px-2.5 py-1 rounded-full border border-primary/30 bg-primary/10 hover:bg-primary/20"
                                                        >
                                                            Open
                                                        </Link>
                                                    </div>
                                                </button>
                                            );
                                        })}

                                        {(childrenByParent.get(currentNodeId) || []).length === 0 && (
                                            <div className="text-center py-10 sm:py-16 animate-fade [animation-delay:200ms]">
                                                <GitBranch className="h-12 w-12 text-muted-foreground/20 mx-auto mb-4" />
                                                <p className="text-muted-foreground">No paths from this episode.</p>
                                            </div>
                                        )}
                                    </div>
                                </div>
                            </div>
                        </div>
                    </div>

                    {filteredChapters.length === 0 && (
                        <div className="text-center py-12 sm:py-20">
                            <GitBranch className="h-12 w-12 text-muted-foreground/20 mx-auto mb-4" />
                            <p className="text-muted-foreground">
                                {activeFilter === 'all'
                                    ? 'No chapters found in this universe.'
                                    : `No ${BRANCH_TYPE_CONFIG[activeFilter as keyof typeof BRANCH_TYPE_CONFIG]?.label.toLowerCase()} chapters found.`}
                            </p>
                        </div>
                    )}
                </div>
            </div>
        </MainLayout>
    );
}

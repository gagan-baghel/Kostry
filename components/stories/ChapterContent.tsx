'use client';

import { useState } from 'react';
import { Badge } from '@/components/ui/badge';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { CommentThread } from '@/components/comments/CommentThread';
import { Button } from '@/components/ui/button';
import { ArrowLeft, Eye, GitBranch, Pencil } from 'lucide-react';
import Link from 'next/link';
import { NavigationBottomSheet } from './NavigationBottomSheet';
import { NavigationFAB } from './NavigationFAB';
import { ChapterActions } from './ChapterActions';
import { MarchingBorder } from '@/components/motion/BranchArt';
import type { BranchSummary, ReaderChapter } from '@/lib/types';
import type { ChapterActionHandlers, ChapterActionStats } from './ChapterActions';
import { AuthSwitch } from '@/components/auth/AuthSwitch';
import { LocalDate } from '@/components/ui/local-date';

interface ChapterContentProps {
    chapter: ReaderChapter;
    fontSize: string;
    storySlug: string;
    readCount?: number;
    branches?: BranchSummary[];
    user?: { _id: string } | null;
    stats?: ChapterActionStats;
    actions?: ChapterActionHandlers;
}

export function ChapterContent({
    chapter,
    fontSize,
    storySlug,
    readCount = 0,
    branches = [],
    user,
    stats,
    actions,
}: ChapterContentProps) {
    const [isNavOpen, setIsNavOpen] = useState(false);

    if (!chapter) return null;

    const authorName = chapter.author?.displayName || chapter.author?.username || 'Anonymous';
    const authorUsername =
        typeof chapter.author?.username === 'string' && chapter.author.username.trim() ? chapter.author.username : null;

    // Inline branch surfacing: the moment a reader finishes a chapter is the
    // highest-intent point to show where the story forks (and to convert a
    // dead-end into a "write the next chapter" prompt). Previously the branches
    // were only reachable via the mobile FAB / desktop sidebar.
    const isPending = chapter.branchType === 'pending';
    const isArchived = !!chapter.isArchived;
    const canonicalBranches = branches.filter((b) => b.branchType === 'canonical');
    const fanBranches = branches.filter((b) => b.branchType === 'fanfiction');
    const orderedBranches = [...canonicalBranches, ...fanBranches];
    const hasBranches = orderedBranches.length > 0;
    const contributeHref = `/stories/${storySlug}/contribute?from=${chapter._id}`;

    return (
        <div className="pb-20 sm:pb-32 px-3 sm:px-4 md:px-0">
            {/* Reading progress, driven by scroll alone (globals.css). */}
            <div aria-hidden="true" className="fixed inset-x-0 top-0 z-[80] h-[3px] sm:sticky sm:-mx-4 sm:-mb-[3px]">
                <div className="reading-progress h-full rounded-r-full bg-gradient-to-r from-primary via-amber-400 to-primary shadow-[0_0_12px_rgb(255_107_53/0.7)]" />
            </div>
            <header className="mb-4 sm:mb-8 pt-2 sm:pt-4">
                {/* Back Button - Desktop only */}
                <Link href={`/stories/${storySlug}`} className="hidden sm:block">
                    <Button
                        variant="ghost"
                        className="mb-4 pl-0 hover:bg-transparent hover:text-amber-500 transition-colors"
                    >
                        <ArrowLeft className="h-4 w-4 mr-2" />
                        Back to Story
                    </Button>
                </Link>

                <div className="block sm:hidden mb-2">
                    <div className="flex items-center gap-2 mb-2">
                        <Avatar className="h-7 w-7 border border-white/10 flex-shrink-0">
                            <AvatarImage src={chapter.author.avatar ?? undefined} />
                            <AvatarFallback className="bg-white/10 text-white/60 text-xs">
                                {chapter.author.displayName?.[0]}
                            </AvatarFallback>
                        </Avatar>
                        <div className="flex items-center gap-1.5 flex-wrap min-w-0 flex-1">
                            <Badge
                                variant="outline"
                                className="border-white/10 text-white/60 bg-white/5 px-1.5 py-0.5 text-[9px] flex-shrink-0"
                            >
                                Episode {chapter.chapterNumber}
                            </Badge>
                            {chapter.branchType === 'fanfiction' && (
                                <Badge
                                    variant="outline"
                                    className="border-[rgb(var(--accent-fan-rgb)/0.35)] text-[rgb(var(--accent-fan-rgb))] bg-[rgb(var(--accent-fan-rgb)/0.08)] px-1.5 py-0.5 text-[9px] flex-shrink-0"
                                >
                                    Alternate
                                </Badge>
                            )}
                            {chapter.isArchived && (
                                <Badge
                                    variant="outline"
                                    className="border-border text-muted-foreground bg-muted/30 px-1.5 py-0.5 text-[9px] flex-shrink-0"
                                >
                                    Archived
                                </Badge>
                            )}
                            <span className="text-white/40 text-[11px] flex-shrink-0">•</span>
                            <span className="text-white/40 text-[11px] flex-shrink-0">
                                <LocalDate value={chapter.createdAt} />
                            </span>
                            <span className="text-white/40 text-[11px] flex-shrink-0">•</span>
                            <span className="flex items-center gap-1 text-white/40 text-[11px] flex-shrink-0">
                                <Eye className="h-3 w-3" />
                                {readCount}
                            </span>
                        </div>
                    </div>
                    <div className="text-[11px] text-white/70 mb-1">
                        <span className="font-semibold">{authorName}</span>
                        {authorUsername && <span className="text-white/40 ml-1">@{authorUsername}</span>}
                    </div>
                </div>

                {/* Desktop: Original layout */}
                <div className="hidden sm:block">
                    <div className="flex items-center gap-3 justify-center md:justify-start mb-4 text-xs font-bold tracking-wider uppercase flex-wrap">
                        <Badge
                            variant="outline"
                            className="border-white/10 text-white/60 bg-white/5 hover:bg-white/10 px-2.5 py-1 text-xs"
                        >
                            Episode {chapter.chapterNumber}
                        </Badge>
                        {chapter.branchType === 'fanfiction' && (
                            <Badge
                                variant="outline"
                                className="border-[rgb(var(--accent-fan-rgb)/0.35)] text-[rgb(var(--accent-fan-rgb))] bg-[rgb(var(--accent-fan-rgb)/0.08)] px-2.5 py-1 text-xs"
                            >
                                Alternate
                            </Badge>
                        )}
                        {chapter.isArchived && (
                            <Badge
                                variant="outline"
                                className="border-border text-muted-foreground bg-muted/30 px-2.5 py-1 text-xs"
                            >
                                Archived
                            </Badge>
                        )}
                        <span className="text-white/20">•</span>
                        <span className="text-white/40 text-xs">
                            <LocalDate value={chapter.createdAt} />
                        </span>
                        <span className="text-white/20">•</span>
                        <span className="flex items-center gap-1.5 text-white/40 text-xs normal-case">
                            <Eye className="h-3.5 w-3.5" />
                            {readCount} {readCount === 1 ? 'read' : 'reads'}
                        </span>
                    </div>
                </div>

                <h1 className="text-[20px] leading-snug sm:text-2xl md:text-3xl lg:text-4xl font-sans font-semibold text-white mb-3 sm:mb-6">
                    {chapter.title}
                </h1>

                {/* Desktop: Author info */}
                <div className="hidden sm:flex items-center gap-3 justify-center md:justify-start">
                    <Avatar className="h-9 w-9 border border-white/10">
                        <AvatarImage src={chapter.author.avatar ?? undefined} />
                        <AvatarFallback className="bg-white/10 text-white/60 text-sm">
                            {chapter.author.displayName?.[0]}
                        </AvatarFallback>
                    </Avatar>
                    <div className="text-left">
                        <div className="text-sm font-semibold text-white/90">{authorName}</div>
                        {authorUsername && <div className="text-xs text-white/40">@{authorUsername}</div>}
                    </div>
                </div>

                {user && chapter.author?._id && String(user._id) === String(chapter.author._id) && (
                    <Link
                        href={`/stories/${storySlug}/chapters/${chapter.slug || chapter._id}/edit`}
                        className="mt-3 inline-flex items-center gap-1.5 text-xs font-medium text-white/50 hover:text-amber-500 transition-colors"
                    >
                        <Pencil className="h-3.5 w-3.5" />
                        Edit episode
                    </Link>
                )}
            </header>

            <div className="relative">
                {/* Reading Content */}
                <article
                    className={`
                    prose prose-invert max-w-none 
                    ${fontSize} leading-normal
                    prose-headings:font-serif prose-headings:font-normal prose-headings:text-white/90
                    prose-p:text-white/80 prose-p:font-light prose-p:my-4 sm:prose-p:my-5
                    prose-strong:text-white/90 prose-strong:font-medium
                    prose-blockquote:border-l-amber-500/50 prose-blockquote:bg-white/[0.02] prose-blockquote:py-2 prose-blockquote:pl-6
                `}
                >
                    {chapter.content
                        .split('\n')
                        .map((paragraph: string, idx: number) =>
                            paragraph.trim() ? <p key={idx}>{paragraph}</p> : <span key={idx} className="block h-3" />,
                        )}
                </article>

                {/* Divider */}
                <div className="my-6 sm:my-12 flex items-center gap-4">
                    <div className="reveal-grow origin-right h-px bg-gradient-to-r from-transparent via-white/15 to-transparent w-full"></div>
                    <div className="reveal text-white/25">§</div>
                    <div className="reveal-grow origin-left h-px bg-gradient-to-r from-transparent via-white/15 to-transparent w-full"></div>
                </div>

                {/* Inline branch navigation.
                    `lg:hidden` because the right sidebar (MainLayout renders it at
                    `hidden lg:flex`) already lists these same branches plus a
                    "Write Next Episode" CTA — showing both duplicated the list on
                    desktop. Below `lg` the sidebar is gone and the FAB is `sm:hidden`,
                    so tablet widths (640–1023px) had NO way to reach the branches at
                    all; this section is what covers that gap. */}
                {!isPending && hasBranches && (
                    <section aria-label="Where this path goes" className="my-6 sm:my-10 lg:hidden">
                        {
                            <>
                                <div className="flex items-center gap-2 mb-3 sm:mb-4">
                                    <GitBranch className="h-4 w-4 text-amber-500" />
                                    <h3 className="text-base sm:text-lg font-serif text-white/90">
                                        Where this path goes
                                    </h3>
                                    <span className="text-[11px] text-white/40">
                                        {canonicalBranches.length} mainline · {fanBranches.length} alternate
                                    </span>
                                </div>
                                <div className="grid gap-2 sm:gap-3">
                                    {orderedBranches.map((branch) => {
                                        const isCanonical = branch.branchType === 'canonical';
                                        return (
                                            <Link
                                                key={branch._id}
                                                href={`/stories/${storySlug}/chapters/${branch.slug || branch._id}`}
                                                className={`reveal block rounded-xl border bg-white/[0.02] p-3 sm:p-4 transition-[background-color,border-color,translate,scale] duration-500 ease-spring hover:bg-white/[0.05] hover:-translate-y-0.5 active:scale-[0.98] ${isCanonical ? 'border-amber-500/25 hover:border-amber-500/60' : 'border-purple-400/20 hover:border-purple-400/50'}`}
                                            >
                                                <div className="flex items-center gap-2 flex-wrap">
                                                    <span
                                                        className={`text-[9px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-full ${isCanonical ? 'bg-amber-500/20 text-amber-300' : 'bg-purple-500/20 text-purple-300'}`}
                                                    >
                                                        {isCanonical ? 'Mainline' : 'Alternate'}
                                                    </span>
                                                    <span className="text-[10px] text-white/40">
                                                        Ep {branch.chapterNumber}
                                                    </span>
                                                    {branch.isArchived && (
                                                        <span className="text-[9px] px-2 py-0.5 rounded-full bg-white/10 text-white/50 border border-white/10">
                                                            Archived
                                                        </span>
                                                    )}
                                                </div>
                                                <div className="mt-1.5 text-sm sm:text-base font-medium text-white/85 line-clamp-2">
                                                    {branch.title}
                                                </div>
                                                <div className="mt-0.5 text-[11px] text-white/40 truncate">
                                                    by{' '}
                                                    {branch.author?.displayName ||
                                                        branch.author?.username ||
                                                        'Anonymous'}
                                                </div>
                                            </Link>
                                        );
                                    })}
                                </div>
                                {!isArchived && (
                                    <div className="mt-4">
                                        <AuthSwitch
                                            signedIn={
                                                <>
                                                    <Button
                                                        asChild
                                                        variant="outline"
                                                        className="border-amber-500/30 text-amber-300 hover:bg-amber-500/10 hover:text-amber-200"
                                                    >
                                                        <Link href={contributeHref}>
                                                            <GitBranch className="h-4 w-4 mr-2" />
                                                            Add your own path
                                                        </Link>
                                                    </Button>
                                                </>
                                            }
                                            signedOut={
                                                <>
                                                    <Button
                                                        asChild
                                                        variant="outline"
                                                        className="border-white/10 text-white/60 hover:text-white hover:bg-white/5"
                                                    >
                                                        <Link href="/login">Log in to add a path</Link>
                                                    </Button>
                                                </>
                                            }
                                        />
                                    </div>
                                )}
                            </>
                        }
                    </section>
                )}

                {/* Dead-end CTA — kept at ALL widths, unlike the list above. The
                    sidebar has no empty state; on a leaf chapter it just renders an
                    empty "Next Paths" block, so this is the only prompt telling a
                    reader the story stops here and they can continue it. */}
                {!isPending && !hasBranches && !isArchived && (
                    <section aria-label="Where this path goes" className="reveal my-6 sm:my-10">
                        {/* The outline keeps marching: a path waiting to be written. */}
                        <div className="relative rounded-2xl bg-amber-500/[0.04] p-6 text-center text-amber-500/40">
                            <MarchingBorder />
                            <GitBranch className="h-6 w-6 text-amber-500/70 mx-auto mb-3" />
                            <h3 className="text-base sm:text-lg font-serif text-white/90 mb-1">This path ends here</h3>
                            <p className="text-xs sm:text-sm text-white/50 mb-4 max-w-sm mx-auto">
                                No one has written what happens next. Be the first to continue the story.
                            </p>
                            <AuthSwitch
                                signedIn={
                                    <>
                                        <Button
                                            asChild
                                            className="bg-amber-500 hover:bg-amber-600 text-black font-bold"
                                        >
                                            <Link href={contributeHref}>
                                                <GitBranch className="h-4 w-4 mr-2" />
                                                Write the next episode
                                            </Link>
                                        </Button>
                                    </>
                                }
                                signedOut={
                                    <>
                                        <Button
                                            asChild
                                            variant="outline"
                                            className="border-white/10 text-white/70 hover:text-white hover:bg-white/5"
                                        >
                                            <Link href="/login">Log in to continue this story</Link>
                                        </Button>
                                    </>
                                }
                            />
                        </div>
                    </section>
                )}

                {/* Mobile Actions (Inline) */}
                {stats && actions && !chapter.isArchived && (
                    <div className="sm:hidden">
                        <ChapterActions variant="mobile" stats={stats} actions={actions} />
                    </div>
                )}
                {chapter.isArchived && (
                    <div className="sm:hidden text-xs text-muted-foreground">
                        This episode is archived. Engagement is disabled.
                    </div>
                )}

                {/* Comments Section */}
                <div id="comments" className="mt-6 sm:mt-12">
                    <h3 className="text-lg sm:text-xl font-serif text-white/90 mb-4 sm:mb-6">Discussion</h3>
                    {!chapter.isArchived && <CommentThread targetType="chapter" targetId={chapter._id} />}
                    {chapter.isArchived && (
                        <div className="text-xs text-muted-foreground">
                            Comments are disabled for archived chapters.
                        </div>
                    )}
                </div>
            </div>

            {/* Mobile Navigation FAB + Bottom Sheet */}
            <NavigationFAB onClick={() => setIsNavOpen(true)} branchCount={branches.length} />

            <NavigationBottomSheet
                isOpen={isNavOpen}
                onClose={() => setIsNavOpen(false)}
                chapter={chapter}
                branches={branches}
                storySlug={storySlug}
                user={user}
            />
        </div>
    );
}

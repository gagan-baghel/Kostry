'use client';

import { useState } from 'react';
import { Badge } from '@/components/ui/badge';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { CommentThread } from '@/components/comments/CommentThread';
import { Button } from '@/components/ui/button';
import { ArrowLeft, Eye } from 'lucide-react';
import Link from 'next/link';
import { NavigationBottomSheet } from './NavigationBottomSheet';
import { NavigationFAB } from './NavigationFAB';
import { ChapterActions } from './ChapterActions';

interface ChapterContentProps {
    chapter: any;
    fontSize: string;
    storySlug: string;
    readCount?: number;
    branches?: any[];
    user?: any;
    stats?: any;
    actions?: any;
}

export function ChapterContent({
    chapter,
    fontSize,
    storySlug,
    readCount = 0,
    branches = [],
    user,
    stats,
    actions
}: ChapterContentProps) {
    const [isNavOpen, setIsNavOpen] = useState(false);

    if (!chapter) return null;

    const authorName = chapter.author?.displayName || chapter.author?.username || 'Anonymous';
    const authorUsername = typeof chapter.author?.username === 'string' && chapter.author.username.trim()
        ? chapter.author.username
        : null;

    return (
        <div className="pb-20 sm:pb-32 px-3 sm:px-4 md:px-0">
            <header className="mb-4 sm:mb-8 pt-2 sm:pt-4">
                {/* Back Button - Desktop only */}
                <Link href={`/stories/${storySlug}`} className="hidden sm:block">
                    <Button variant="ghost" className="mb-4 pl-0 hover:bg-transparent hover:text-amber-500 transition-colors">
                        <ArrowLeft className="h-4 w-4 mr-2" />
                        Back to Story
                    </Button>
                </Link>

                <div className="block sm:hidden mb-2">
                    <div className="flex items-center gap-2 mb-2">
                        <Avatar className="h-7 w-7 border border-white/10 flex-shrink-0">
                            <AvatarImage src={chapter.author.avatar} />
                            <AvatarFallback className="bg-white/10 text-white/60 text-xs">
                                {chapter.author.displayName?.[0]}
                            </AvatarFallback>
                        </Avatar>
                        <div className="flex items-center gap-1.5 flex-wrap min-w-0 flex-1">
                            <Badge variant="outline" className="border-white/10 text-white/60 bg-white/5 px-1.5 py-0.5 text-[9px] flex-shrink-0">
                                Episode {chapter.chapterNumber}
                            </Badge>
                            {chapter.branchType === 'fanfiction' && (
                                <Badge variant="outline" className="border-[rgb(var(--accent-fan-rgb)/0.35)] text-[rgb(var(--accent-fan-rgb))] bg-[rgb(var(--accent-fan-rgb)/0.08)] px-1.5 py-0.5 text-[9px] flex-shrink-0">
                                    Alternate
                                </Badge>
                            )}
                            {chapter.isArchived && (
                                <Badge variant="outline" className="border-border text-muted-foreground bg-muted/30 px-1.5 py-0.5 text-[9px] flex-shrink-0">
                                    Archived
                                </Badge>
                            )}
                            <span className="text-white/40 text-[11px] flex-shrink-0">•</span>
                            <span className="text-white/40 text-[11px] flex-shrink-0">
                                {chapter.createdAtLabel || chapter.createdAt}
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
                        {authorUsername && (
                            <span className="text-white/40 ml-1">@{authorUsername}</span>
                        )}
                    </div>
                </div>

                {/* Desktop: Original layout */}
                <div className="hidden sm:block">
                    <div className="flex items-center gap-3 justify-center md:justify-start mb-4 text-xs font-bold tracking-wider uppercase flex-wrap">
                        <Badge variant="outline" className="border-white/10 text-white/60 bg-white/5 hover:bg-white/10 px-2.5 py-1 text-xs">
                            Episode {chapter.chapterNumber}
                        </Badge>
                        {chapter.branchType === 'fanfiction' && (
                            <Badge variant="outline" className="border-[rgb(var(--accent-fan-rgb)/0.35)] text-[rgb(var(--accent-fan-rgb))] bg-[rgb(var(--accent-fan-rgb)/0.08)] px-2.5 py-1 text-xs">
                                Alternate
                            </Badge>
                        )}
                        {chapter.isArchived && (
                            <Badge variant="outline" className="border-border text-muted-foreground bg-muted/30 px-2.5 py-1 text-xs">
                                Archived
                            </Badge>
                        )}
                        <span className="text-white/20">•</span>
                        <span className="text-white/40 text-xs">
                            {chapter.createdAtLabel || chapter.createdAt}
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
                        <AvatarImage src={chapter.author.avatar} />
                        <AvatarFallback className="bg-white/10 text-white/60 text-sm">
                            {chapter.author.displayName?.[0]}
                        </AvatarFallback>
                    </Avatar>
                    <div className="text-left">
                        <div className="text-sm font-semibold text-white/90">
                            {authorName}
                        </div>
                        {authorUsername && (
                            <div className="text-xs text-white/40">
                                @{authorUsername}
                            </div>
                        )}
                    </div>
                </div>
            </header>

            <div className="relative">
                {/* Reading Content */}
                <article className={`
                    prose prose-invert max-w-none 
                    ${fontSize} leading-normal
                    prose-headings:font-serif prose-headings:font-normal prose-headings:text-white/90
                    prose-p:text-white/80 prose-p:font-light prose-p:my-4 sm:prose-p:my-5
                    prose-strong:text-white/90 prose-strong:font-medium
                    prose-blockquote:border-l-amber-500/50 prose-blockquote:bg-white/[0.02] prose-blockquote:py-2 prose-blockquote:pl-6
                `}>
                    {chapter.content.split('\n').map((paragraph: string, idx: number) => (
                        paragraph.trim()
                            ? <p key={idx}>{paragraph}</p>
                            : <span key={idx} className="block h-3" />
                    ))}
                </article>

                {/* Divider */}
                <div className="my-6 sm:my-12 flex items-center gap-4">
                    <div className="h-px bg-gradient-to-r from-transparent via-white/10 to-transparent w-full"></div>
                    <div className="text-white/20">§</div>
                    <div className="h-px bg-gradient-to-r from-transparent via-white/10 to-transparent w-full"></div>
                </div>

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
                    {!chapter.isArchived && (
                        <CommentThread targetType="chapter" targetId={chapter._id} />
                    )}
                    {chapter.isArchived && (
                        <div className="text-xs text-muted-foreground">
                            Comments are disabled for archived chapters.
                        </div>
                    )}
                </div>
            </div>

            {/* Mobile Navigation FAB + Bottom Sheet */}
            <NavigationFAB
                onClick={() => setIsNavOpen(true)}
                branchCount={branches.length}
            />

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

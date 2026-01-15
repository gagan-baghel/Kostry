'use client';

import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import {
    GitBranch,
    ArrowLeft,
    ChevronDown,
    ChevronUp,
} from 'lucide-react';
import Link from 'next/link';

interface ChapterMobileNavigationProps {
    chapter: any;
    branches: any[];
    storySlug: string;
    user: any;
}

export function ChapterMobileNavigation({
    chapter,
    branches,
    storySlug,
    user
}: ChapterMobileNavigationProps) {
    const [isExpanded, setIsExpanded] = useState(branches.length <= 2);

    if (!chapter) return null;

    return (
        <div className="sm:hidden space-y-3 py-4 border-t border-white/5">
            {/* Compact Header: Chapter indicator + Location */}
            <div className="flex items-center gap-2 flex-wrap">
                <Badge
                    variant="outline"
                    className="border-white/10 text-white/60 bg-white/5 px-2.5 py-1 text-[10px] font-bold uppercase tracking-wide"
                >
                    Ch {chapter.chapterNumber} • {chapter.author.username}
                </Badge>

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

            {/* Parent Navigation (if exists) */}
            {chapter.parentChapter && (
                <Link
                    href={`/stories/${storySlug}/chapters/${chapter.parentChapter.slug || chapter.parentChapter._id}`}
                    className="block"
                >
                    <div className="flex items-center gap-2.5 p-2.5 rounded-lg bg-white/[0.03] border border-white/5 hover:bg-white/[0.06] hover:border-amber-500/30 transition-all active:scale-[0.98]">
                        <div className="h-8 w-8 rounded-full bg-black/40 flex items-center justify-center text-white/60 flex-shrink-0">
                            <ArrowLeft className="h-3.5 w-3.5" />
                        </div>
                        <div className="flex-1 min-w-0">
                            <div className="text-xs font-medium text-white/80 truncate">
                                {chapter.parentChapter.title}
                            </div>
                            <div className="text-[10px] text-white/40">
                                Ch {chapter.parentChapter.chapterNumber} • {chapter.parentChapter.chapterNumber === '1' ? 'Story Start' : 'Previous'}
                            </div>
                        </div>
                    </div>
                </Link>
            )}

            {/* Next Options Section */}
            {branches.length > 0 && (
                <div className="space-y-2">
                    <div className="flex items-center justify-between">
                        <div className="flex items-center gap-1.5">
                            <GitBranch className="h-3.5 w-3.5 text-amber-500" />
                            <h4 className="text-[10px] font-bold text-white/60 uppercase tracking-wider">
                                Next Options ({branches.length})
                            </h4>
                        </div>

                        {branches.length > 2 && (
                            <button
                                onClick={() => setIsExpanded(!isExpanded)}
                                className="flex items-center gap-1 text-[10px] text-white/40 hover:text-white/60 transition-colors"
                            >
                                {isExpanded ? (
                                    <>
                                        <span>Collapse</span>
                                        <ChevronUp className="h-3 w-3" />
                                    </>
                                ) : (
                                    <>
                                        <span>Expand</span>
                                        <ChevronDown className="h-3 w-3" />
                                    </>
                                )}
                            </button>
                        )}
                    </div>

                    <div className="space-y-2">
                        {(isExpanded ? branches : branches.slice(0, 2)).map((branch: any) => (
                            <Link
                                key={branch._id}
                                href={`/stories/${storySlug}/chapters/${branch.slug || branch._id}`}
                                className="block"
                            >
                                <div className="relative pl-3 border-l-2 border-white/10 hover:border-amber-500/50 transition-all active:scale-[0.98] py-2">
                                    <div className="text-xs font-medium text-white/80 line-clamp-2 mb-1">
                                        {branch.title}
                                    </div>
                                    <div className="flex items-center gap-1.5 text-[10px] text-white/40">
                                        <span>Ch {branch.chapterNumber}</span>
                                        <span>•</span>
                                        <span className="truncate">{branch.author.displayName}</span>
                                    </div>
                                </div>
                            </Link>
                        ))}
                    </div>
                </div>
            )}

            {/* Write Next Chapter CTA */}
            <div className="pt-2">
                {user ? (
                    <Button
                        className="w-full bg-amber-500 hover:bg-amber-600 text-black font-bold h-10 text-xs tracking-wide uppercase active:scale-[0.98] transition-transform"
                        onClick={() => window.location.href = `/stories/${storySlug}/contribute?from=${chapter._id}`}
                    >
                        <GitBranch className="h-3.5 w-3.5 mr-2" />
                        Write Next Chapter
                    </Button>
                ) : (
                    <Button
                        variant="outline"
                        className="w-full border-white/10 text-white/60 hover:text-white hover:bg-white/5 h-10 text-xs"
                        onClick={() => window.location.href = '/login'}
                    >
                        Login to Contribute
                    </Button>
                )}
            </div>

            {/* No continuation message */}
            {branches.length === 0 && (
                <div className="text-center py-6 px-4 bg-white/[0.02] rounded-lg border border-white/5">
                    <div className="text-xs text-white/40 mb-2">No continuation yet</div>
                    <div className="text-[10px] text-white/30">Be the first to write the next chapter</div>
                </div>
            )}
        </div>
    );
}

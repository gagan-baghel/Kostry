import Link from 'next/link';
import { ChevronRight } from 'lucide-react';
import { cn } from '@/lib/utils';
import { LocalDate } from '@/components/ui/local-date';

export interface EpisodeChapter {
    _id: string;
    chapterNumber: string;
    baseChapterNumber: number;
    title: string;
    slug: string;
    branchType: 'canonical' | 'fanfiction';
    isArchived?: boolean;
    author: {
        _id?: string;
        displayName: string;
        username?: string | null;
    };
    createdAt: string;
}

type AuthorRef = { _id?: string; username?: string | null; displayName?: string } | undefined;

function isSameAuthor(left: AuthorRef, right: AuthorRef) {
    if (left?._id && right?._id) {
        return String(left._id) === String(right._id);
    }
    if (left?.username && right?.username) {
        return left.username === right.username;
    }
    return !!left?.displayName && left.displayName === right?.displayName;
}

/** One episode in the list; `index` staggers the cards' entrance in reading order. */
export function EpisodeCard({
    chapter,
    story,
    index,
}: {
    chapter: EpisodeChapter;
    story: { _id: string; slug?: string; author?: EpisodeChapter['author'] };
    index: number;
}) {
    return (
        <Link href={`/stories/${story.slug || story._id}/chapters/${chapter.slug || chapter._id}`}>
            <div
                className="stagger-item group relative rounded-xl sm:rounded-2xl border border-border bg-card/30 hover:bg-card/60 hover:border-primary/30 hover:-translate-y-0.5 hover:shadow-[0_8px_30px_-12px_rgb(255_107_53/0.35)] transition-[background-color,border-color,translate,box-shadow] duration-500 ease-spring p-3 sm:p-5"
                style={{ '--i': index } as React.CSSProperties}
            >
                <div className="flex items-center justify-between gap-2 sm:gap-4">
                    <div className="space-y-1 sm:space-y-2 flex-1 min-w-0">
                        <div className="flex items-center gap-1.5 sm:gap-2 flex-wrap">
                            <span
                                className={cn(
                                    'px-1.5 sm:px-2 py-0.5 rounded text-[9px] sm:text-[10px] font-black uppercase tracking-widest border flex-shrink-0',
                                    chapter.branchType === 'canonical'
                                        ? 'bg-foreground text-background border-foreground'
                                        : 'bg-primary/10 text-primary border-primary/20',
                                )}
                            >
                                Ep. {chapter.chapterNumber}
                            </span>
                            {chapter.isArchived && (
                                <span className="px-1.5 sm:px-2 py-0.5 rounded text-[9px] sm:text-[10px] font-black uppercase tracking-widest border flex-shrink-0 bg-muted/40 text-muted-foreground border-border">
                                    Archived
                                </span>
                            )}
                            <span className="text-[9px] sm:text-[11px] text-muted-foreground font-bold hidden sm:inline">
                                <LocalDate value={chapter.createdAt} />
                            </span>
                        </div>
                        <h3 className="text-sm sm:text-lg font-black text-foreground group-hover:text-primary transition-colors line-clamp-2">
                            {chapter.title}
                        </h3>
                        <div className="flex items-center gap-1 sm:gap-1.5">
                            <span className="text-[10px] sm:text-xs text-muted-foreground">
                                {isSameAuthor(chapter.author, story.author) ? 'Author' : 'Contributed by'}
                            </span>
                            <span className="text-[10px] sm:text-xs text-foreground font-bold truncate">
                                {chapter.author.displayName}
                            </span>
                        </div>
                    </div>
                    <div className="h-6 w-6 sm:h-8 sm:w-8 rounded-full border border-border flex items-center justify-center text-muted-foreground group-hover:border-primary group-hover:text-primary group-hover:bg-primary/10 group-hover:translate-x-0.5 transition-[color,border-color,background-color,translate] duration-500 ease-spring flex-shrink-0">
                        <ChevronRight className="h-3 w-3 sm:h-4 sm:w-4" />
                    </div>
                </div>
            </div>
        </Link>
    );
}

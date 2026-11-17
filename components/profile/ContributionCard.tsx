import Link from 'next/link';
import { cn } from '@/lib/utils';
import { GitBranch, Calendar } from 'lucide-react';
import { LocalDate } from '@/components/ui/local-date';

interface Contribution {
    _id: string;
    chapterNumber: string;
    title: string;
    slug?: string;
    branchType: 'canonical' | 'fanfiction' | 'pending';
    isArchived?: boolean;
    parentChapter?: {
        chapterNumber: string;
        title: string;
        slug?: string;
    };
    createdAt: string;
    story: {
        _id: string;
        title: string;
        description: string;
        genre: string;
        tags?: string[];
        stats: {
            totalChapters: number;
            totalBranches: number;
            totalReads: number;
            totalLikes: number;
        };
        slug?: string;
    } | null;
}

const BRANCH_TYPE_CONFIG = {
    canonical: {
        label: 'Mainline',
        icon: '✓',
        color: 'text-green-500',
        bgColor: 'bg-green-500/10',
        borderColor: 'border-green-500/20',
    },
    fanfiction: {
        label: 'Alternate',
        icon: '★',
        color: 'text-purple-500',
        bgColor: 'bg-purple-500/10',
        borderColor: 'border-purple-500/20',
    },
    pending: {
        label: 'Under Review',
        icon: '⏳',
        color: 'text-amber-500',
        bgColor: 'bg-amber-500/10',
        borderColor: 'border-amber-500/20',
    },
};

export function ContributionCard({ contribution }: { contribution: Contribution }) {
    if (!contribution.story) {
        return null;
    }

    const config = BRANCH_TYPE_CONFIG[contribution.branchType];
    const storySlug = contribution.story.slug || contribution.story._id;
    const universeUrl = `/stories/${storySlug}/universe?focus=${contribution._id}`;

    return (
        <Link href={universeUrl}>
            <div className="group border-b border-border hover:bg-card/50 transition-all duration-200 p-3 sm:p-4">
                <div className="space-y-3">
                    {/* Story Title */}
                    <div>
                        <h3 className="text-sm sm:text-base font-bold text-foreground group-hover:text-primary transition-colors">
                            {contribution.story.title}
                        </h3>
                        <p className="text-xs sm:text-sm text-muted-foreground line-clamp-2 mt-1">
                            {contribution.story.description}
                        </p>
                    </div>

                    {/* Contribution Details */}
                    <div className="flex items-center gap-2 flex-wrap">
                        <span
                            className={cn(
                                'px-2 py-1 rounded-full text-xs font-bold border inline-flex items-center gap-1',
                                config.bgColor,
                                config.color,
                                config.borderColor,
                            )}
                        >
                            <span>{config.icon}</span>
                            <span>{config.label}</span>
                        </span>
                        {contribution.isArchived && (
                            <span className="px-2 py-1 rounded-full text-xs font-bold border inline-flex items-center gap-1 bg-muted/40 text-muted-foreground border-border">
                                Archived
                            </span>
                        )}
                        <span className="text-xs text-muted-foreground">Episode {contribution.chapterNumber}</span>
                        {contribution.parentChapter && (
                            <span className="text-xs text-muted-foreground flex items-center gap-1">
                                <GitBranch className="h-3 w-3" />
                                from Ep. {contribution.parentChapter.chapterNumber}
                            </span>
                        )}
                    </div>

                    {/* Episode Title */}
                    <div className="text-xs sm:text-sm text-foreground/80">
                        <span className="font-medium">"{contribution.title}"</span>
                    </div>

                    {/* Metadata */}
                    <div className="flex items-center gap-3 text-[11px] sm:text-xs text-muted-foreground">
                        <span className="flex items-center gap-1">
                            <Calendar className="h-3 w-3" />
                            <LocalDate value={contribution.createdAt} />
                        </span>
                        <span className="px-2 py-0.5 rounded-full bg-primary/10 border border-primary/20 text-primary text-[10px] uppercase tracking-wider font-bold">
                            {contribution.story.genre}
                        </span>
                    </div>
                </div>
            </div>
        </Link>
    );
}

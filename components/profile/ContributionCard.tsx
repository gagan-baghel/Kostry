import Link from 'next/link';
import { cn } from '@/lib/utils';
import { GitBranch, Calendar, User } from 'lucide-react';

interface Contribution {
    _id: string;
    chapterNumber: string;
    title: string;
    slug?: string;
    branchType: 'canonical' | 'fanfiction' | 'pending' | 'rejected' | 'independent';
    parentChapter?: {
        chapterNumber: string;
        title: string;
        slug?: string;
    };
    rejectionMetadata?: {
        rejectedAt: string;
        rejectedBy: {
            username: string;
            displayName: string;
        };
        reason?: string;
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
        label: 'Canonical',
        icon: '✓',
        color: 'text-green-500',
        bgColor: 'bg-green-500/10',
        borderColor: 'border-green-500/20',
    },
    fanfiction: {
        label: 'Fan Fiction',
        icon: '★',
        color: 'text-purple-500',
        bgColor: 'bg-purple-500/10',
        borderColor: 'border-purple-500/20',
    },
    independent: {
        label: 'Independent',
        icon: '★',
        color: 'text-purple-500',
        bgColor: 'bg-purple-500/10',
        borderColor: 'border-purple-500/20',
    },
    rejected: {
        label: 'Rejected',
        icon: '✗',
        color: 'text-red-500',
        bgColor: 'bg-red-500/10',
        borderColor: 'border-red-500/20',
    },
    pending: {
        label: 'Pending Review',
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
            <div className="group border-b border-border hover:bg-card/50 transition-all duration-200 p-4">
                <div className="space-y-3">
                    {/* Story Title */}
                    <div>
                        <h3 className="font-bold text-foreground group-hover:text-primary transition-colors">
                            {contribution.story.title}
                        </h3>
                        <p className="text-sm text-muted-foreground line-clamp-2 mt-1">
                            {contribution.story.description}
                        </p>
                    </div>

                    {/* Contribution Details */}
                    <div className="flex items-center gap-2 flex-wrap">
                        <span className={cn(
                            "px-2 py-1 rounded-full text-xs font-bold border inline-flex items-center gap-1",
                            config.bgColor,
                            config.color,
                            config.borderColor
                        )}>
                            <span>{config.icon}</span>
                            <span>{config.label}</span>
                        </span>
                        <span className="text-xs text-muted-foreground">
                            Chapter {contribution.chapterNumber}
                        </span>
                        {contribution.parentChapter && (
                            <span className="text-xs text-muted-foreground flex items-center gap-1">
                                <GitBranch className="h-3 w-3" />
                                from Ch. {contribution.parentChapter.chapterNumber}
                            </span>
                        )}
                    </div>

                    {/* Chapter Title */}
                    <div className="text-sm text-foreground/80">
                        <span className="font-medium">"{contribution.title}"</span>
                    </div>

                    {/* Rejection Info */}
                    {contribution.rejectionMetadata && (
                        <div className="text-xs text-red-400/80 italic bg-red-500/5 border border-red-500/10 rounded-lg p-2">
                            <span className="font-bold">Rejected:</span> {contribution.rejectionMetadata.reason || 'No reason provided'}
                        </div>
                    )}

                    {/* Metadata */}
                    <div className="flex items-center gap-4 text-xs text-muted-foreground">
                        <span className="flex items-center gap-1">
                            <Calendar className="h-3 w-3" />
                            {new Date(contribution.createdAt).toLocaleDateString()}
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

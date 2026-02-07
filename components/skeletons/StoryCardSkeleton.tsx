import { Skeleton } from '@/components/ui/skeleton';

interface StoryCardSkeletonProps {
    count?: number;
}

export function StoryCardSkeleton({ count = 1 }: StoryCardSkeletonProps) {
    return (
        <>
            {Array.from({ length: count }).map((_, index) => (
                <div
                    key={index}
                    className="flex px-4 sm:px-5 py-3 sm:py-3.5 border-b border-border/60 min-h-[150px] sm:min-h-[160px]"
                >
                    <div className="flex-1 space-y-2 sm:space-y-2.5 min-w-0">
                        {/* Header Row (title + date) */}
                        <div className="flex items-start justify-between gap-2">
                            <div className="min-w-0 space-y-1.5 flex-1">
                                <Skeleton className="h-4 sm:h-4.5 w-2/3 bg-muted" />
                                <Skeleton className="h-3.5 sm:h-4 w-1/3 bg-muted" />
                                <Skeleton className="h-3.5 sm:h-4 w-1/4 bg-muted" />
                            </div>
                            <Skeleton className="h-3.5 sm:h-4 w-12 bg-muted" />
                        </div>

                        {/* Description - 2 lines */}
                        <div className="space-y-1.5">
                            <Skeleton className="h-3.5 sm:h-4 w-full bg-muted" />
                            <Skeleton className="h-3.5 sm:h-4 w-2/3 bg-muted" />
                        </div>

                        {/* Action Icons Row */}
                        <div className="flex items-center gap-4 sm:gap-6 pt-1">
                            <div className="flex items-center gap-1.5 sm:gap-2">
                                <Skeleton className="h-4 w-4 rounded-full bg-muted" />
                                <Skeleton className="h-3.5 w-6 bg-muted" />
                            </div>
                            <div className="flex items-center gap-1.5 sm:gap-2">
                                <Skeleton className="h-4 w-4 rounded-full bg-muted" />
                                <Skeleton className="h-3.5 w-6 bg-muted" />
                            </div>
                            <div className="flex items-center gap-1.5 sm:gap-2">
                                <Skeleton className="h-4 w-4 rounded-full bg-muted" />
                                <Skeleton className="h-3.5 w-6 bg-muted" />
                            </div>
                            <div className="flex items-center gap-2 ml-auto">
                                <Skeleton className="h-4 w-4 rounded-full bg-muted" />
                                <Skeleton className="h-4 w-4 rounded-full bg-muted" />
                            </div>
                        </div>
                    </div>
                </div>
            ))}
        </>
    );
}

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
                    className="flex px-4 sm:px-5 py-3.5 sm:py-4 border-b border-border/60 min-h-[160px] sm:min-h-[180px]"
                >
                    <div className="flex-1 space-y-2 sm:space-y-2.5 min-w-0">
                        {/* Author Info */}
                        <div className="flex items-center gap-1.5">
                            <Skeleton className="h-4 w-24 sm:w-28 bg-muted" />
                            <Skeleton className="h-4 w-10 bg-muted" />
                            <Skeleton className="h-4 w-14 bg-muted" />
                        </div>

                        {/* Title - 2 lines */}
                        <div className="space-y-1.5">
                            <Skeleton className="h-5 sm:h-6 w-full bg-muted" />
                            <Skeleton className="h-5 sm:h-6 w-3/4 bg-muted" />
                        </div>

                        {/* Description - 3 lines */}
                        <div className="space-y-1.5">
                            <Skeleton className="h-4 w-full bg-muted" />
                            <Skeleton className="h-4 w-full bg-muted" />
                            <Skeleton className="h-4 w-2/3 bg-muted" />
                        </div>

                        {/* Action Icons Row */}
                        <div className="flex items-center gap-8 sm:gap-12 pt-1 sm:pt-2">
                            <div className="flex items-center gap-1.5 sm:gap-2">
                                <Skeleton className="h-6 w-6 sm:h-7 sm:w-7 rounded-full bg-muted" />
                                <Skeleton className="h-4 w-6 bg-muted" />
                            </div>
                            <div className="flex items-center gap-1.5 sm:gap-2">
                                <Skeleton className="h-6 w-6 sm:h-7 sm:w-7 rounded-full bg-muted" />
                                <Skeleton className="h-4 w-6 bg-muted" />
                            </div>
                            <div className="flex items-center gap-1.5 sm:gap-2">
                                <Skeleton className="h-6 w-6 sm:h-7 sm:w-7 rounded-full bg-muted" />
                                <Skeleton className="h-4 w-6 bg-muted" />
                            </div>
                            <div className="flex items-center gap-2">
                                <Skeleton className="h-6 w-6 sm:h-7 sm:w-7 rounded-full bg-muted" />
                                <Skeleton className="h-6 w-6 sm:h-7 sm:w-7 rounded-full bg-muted" />
                            </div>
                        </div>
                    </div>
                </div>
            ))}
        </>
    );
}

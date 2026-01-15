import { Skeleton } from '@/components/ui/skeleton';
import { cn } from '@/lib/utils';

interface StoryCardSkeletonProps {
    count?: number;
}

export function StoryCardSkeleton({ count = 1 }: StoryCardSkeletonProps) {
    return (
        <>
            {Array.from({ length: count }).map((_, index) => (
                <div
                    key={index}
                    className="flex gap-3 sm:gap-4 p-3 sm:p-4 border-b border-border"
                >
                    {/* Avatar */}
                    <div className="shrink-0">
                        <Skeleton className="h-9 w-9 sm:h-10 sm:w-10 rounded-full bg-muted" />
                    </div>

                    <div className="flex-1 space-y-2 sm:space-y-2.5 min-w-0">
                        {/* Author Info */}
                        <div className="flex items-center gap-1.5">
                            <Skeleton className="h-4 w-24 sm:w-28 bg-muted" />
                            <Skeleton className="h-4 w-20 sm:w-24 bg-muted" />
                            <Skeleton className="h-4 w-8 bg-muted" />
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

                        {/* Genre Badge & Tags */}
                        <div className="flex gap-1.5 sm:gap-2 pt-1">
                            <Skeleton className="h-5 w-16 sm:w-20 rounded-full bg-muted" />
                            <Skeleton className="h-5 w-12 sm:w-16 rounded-full bg-muted" />
                            <Skeleton className="h-5 w-14 sm:w-18 rounded-full bg-muted" />
                        </div>

                        {/* Action Icons Row */}
                        <div className="flex items-center gap-8 sm:gap-12 pt-1 sm:pt-2">
                            <div className="flex items-center gap-1.5 sm:gap-2">
                                <Skeleton className="h-8 w-8 sm:h-9 sm:w-9 rounded-full bg-muted" />
                                <Skeleton className="h-4 w-6 bg-muted" />
                            </div>
                            <div className="flex items-center gap-1.5 sm:gap-2">
                                <Skeleton className="h-8 w-8 sm:h-9 sm:w-9 rounded-full bg-muted" />
                                <Skeleton className="h-4 w-6 bg-muted" />
                            </div>
                            <div className="flex items-center gap-1.5 sm:gap-2">
                                <Skeleton className="h-8 w-8 sm:h-9 sm:w-9 rounded-full bg-muted" />
                                <Skeleton className="h-4 w-6 bg-muted" />
                            </div>
                            <div className="flex items-center gap-0">
                                <Skeleton className="h-8 w-8 sm:h-9 sm:w-9 rounded-full bg-muted" />
                                <Skeleton className="h-8 w-8 sm:h-9 sm:w-9 rounded-full bg-muted" />
                            </div>
                        </div>
                    </div>
                </div>
            ))}
        </>
    );
}

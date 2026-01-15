import { Skeleton } from '@/components/ui/skeleton';

interface CommentSkeletonProps {
    count?: number;
}

export function CommentSkeleton({ count = 3 }: CommentSkeletonProps) {
    return (
        <>
            {Array.from({ length: count }).map((_, index) => (
                <div key={index} className="space-y-3">
                    <div className="flex gap-3">
                        {/* Avatar */}
                        <Skeleton className="h-10 w-10 rounded-full bg-muted flex-shrink-0" />

                        <div className="flex-1 space-y-2">
                            {/* Author Name */}
                            <Skeleton className="h-4 w-28 bg-muted" />

                            {/* Comment Content - 2-3 lines */}
                            <div className="space-y-1.5">
                                <Skeleton className="h-4 w-full bg-muted" />
                                <Skeleton className="h-4 w-full bg-muted" />
                                <Skeleton className="h-4 w-2/3 bg-muted" />
                            </div>

                            {/* Action Buttons Row */}
                            <div className="flex items-center gap-4 pt-1">
                                <Skeleton className="h-3 w-12 bg-muted" />
                                <Skeleton className="h-3 w-12 bg-muted" />
                            </div>
                        </div>
                    </div>
                </div>
            ))}
        </>
    );
}

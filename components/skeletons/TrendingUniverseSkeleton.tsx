import { Skeleton } from '@/components/ui/skeleton';

interface TrendingUniverseSkeletonProps {
    count?: number;
}

export function TrendingUniverseSkeleton({ count = 3 }: TrendingUniverseSkeletonProps) {
    return (
        <>
            {Array.from({ length: count }).map((_, index) => (
                <div key={index} className="space-y-2 py-2">
                    {/* Category Label */}
                    <Skeleton className="h-3 w-32 bg-muted" />

                    {/* Title - 2 lines */}
                    <div className="space-y-1">
                        <Skeleton className="h-4 w-full bg-muted" />
                        <Skeleton className="h-4 w-3/4 bg-muted" />
                    </div>

                    {/* Stats Line */}
                    <Skeleton className="h-3 w-28 bg-muted" />
                </div>
            ))}
        </>
    );
}

import { Skeleton } from '@/components/ui/skeleton';

interface UserCardSkeletonProps {
    count?: number;
}

export function UserCardSkeleton({ count = 3 }: UserCardSkeletonProps) {
    return (
        <>
            {Array.from({ length: count }).map((_, index) => (
                <div key={index} className="flex items-center justify-between">
                    <div className="flex items-center gap-3 flex-1 min-w-0">
                        {/* Avatar */}
                        <Skeleton className="h-10 w-10 rounded-full bg-muted flex-shrink-0" />

                        <div className="flex-1 min-w-0 space-y-1.5">
                            {/* Display Name */}
                            <Skeleton className="h-4 w-24 bg-muted" />
                            {/* Username */}
                            <Skeleton className="h-3 w-20 bg-muted" />
                        </div>
                    </div>

                    {/* Follow Button */}
                    <Skeleton className="h-8 w-20 rounded-full bg-muted flex-shrink-0" />
                </div>
            ))}
        </>
    );
}

import { Skeleton } from '@/components/ui/skeleton';

interface NotificationSkeletonProps {
    count?: number;
}

export function NotificationSkeleton({ count = 5 }: NotificationSkeletonProps) {
    return (
        <>
            {Array.from({ length: count }).map((_, index) => (
                <div key={index} className="p-3 sm:p-4 border-b border-border">
                    <div className="flex gap-4 min-h-[72px]">
                        {/* Icon Circle */}
                        <div className="mt-1">
                            <Skeleton className="h-8 w-8 rounded-full bg-muted" />
                        </div>

                        <div className="flex-1 space-y-1">
                            <div className="flex items-center gap-2">
                                {/* Avatar */}
                                <Skeleton className="h-8 w-8 rounded-full bg-muted" />

                                <div className="flex-1 space-y-1.5">
                                    {/* Notification Text */}
                                    <Skeleton className="h-4 w-2/3 bg-muted" />
                                    <Skeleton className="h-4 w-1/2 bg-muted" />
                                </div>
                            </div>
                            {/* Timestamp */}
                            <Skeleton className="h-3 w-20 bg-muted" />
                        </div>
                    </div>
                </div>
            ))}
        </>
    );
}

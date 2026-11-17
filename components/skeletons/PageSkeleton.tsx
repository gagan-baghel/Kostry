import { Skeleton } from '@/components/ui/skeleton';

/** Placeholder for a signed-in page while the session check finishes. */
export function PageSkeleton() {
    return (
        <div className="p-4 sm:p-6 space-y-4" aria-busy="true" aria-label="Loading">
            <Skeleton className="h-7 w-48" />
            <Skeleton className="h-4 w-full max-w-md" />
            <Skeleton className="h-32 w-full" />
            <Skeleton className="h-32 w-full" />
        </div>
    );
}

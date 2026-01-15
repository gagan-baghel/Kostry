import { Skeleton } from '@/components/ui/skeleton';

export function ProfileHeaderSkeleton() {
    return (
        <div className="flex flex-col min-h-screen pb-20 sm:pb-0">
            {/* Sticky Header */}
            <header className="sticky top-0 z-30 bg-background/80 backdrop-blur-md border-b border-border flex items-center justify-between px-3 sm:px-4 py-2 gap-4">
                <div className="flex-1 space-y-1">
                    <Skeleton className="h-5 w-32 bg-muted" />
                    <Skeleton className="h-3 w-20 bg-muted" />
                </div>
            </header>

            {/* Profile Cover & Avatar Area */}
            <div className="relative pb-4">
                {/* Cover Photo */}
                <Skeleton className="h-32 sm:h-40 w-full bg-muted" />

                <div className="px-3 sm:px-4 -mt-12 sm:-mt-16 flex justify-between items-end">
                    {/* Avatar */}
                    <Skeleton className="h-24 w-24 sm:h-32 sm:w-32 rounded-full bg-muted border-4 border-background" />

                    {/* Action Button */}
                    <div className="pb-4">
                        <Skeleton className="h-9 w-28 rounded-full bg-muted" />
                    </div>
                </div>

                {/* Profile Info */}
                <div className="px-4 mt-2 space-y-3">
                    {/* Name & Username */}
                    <div className="space-y-1">
                        <Skeleton className="h-6 w-40 bg-muted" />
                        <Skeleton className="h-4 w-24 bg-muted" />
                    </div>

                    {/* Bio */}
                    <div className="space-y-1.5">
                        <Skeleton className="h-4 w-full bg-muted" />
                        <Skeleton className="h-4 w-3/4 bg-muted" />
                    </div>

                    {/* Meta Info */}
                    <div className="flex gap-4">
                        <Skeleton className="h-4 w-28 bg-muted" />
                        <Skeleton className="h-4 w-32 bg-muted" />
                    </div>

                    {/* Follow Stats */}
                    <div className="flex gap-4">
                        <Skeleton className="h-4 w-24 bg-muted" />
                        <Skeleton className="h-4 w-24 bg-muted" />
                    </div>
                </div>
            </div>

            {/* Tabs Skeleton */}
            <div className="flex border-b border-border">
                <Skeleton className="flex-1 h-14 bg-muted/20" />
                <Skeleton className="flex-1 h-14 bg-muted/20" />
                <Skeleton className="flex-1 h-14 bg-muted/20" />
            </div>
        </div>
    );
}

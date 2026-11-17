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

            {/* Profile Header */}
            <div className="px-3 sm:px-4 pt-3 sm:pt-4 pb-3 space-y-4">
                <div className="flex items-start justify-between gap-3">
                    <div className="flex items-start gap-3 min-w-0">
                        <Skeleton className="h-11 w-11 sm:h-16 sm:w-16 rounded-full bg-muted" />
                        <div className="space-y-2">
                            <Skeleton className="h-5 w-40 bg-muted" />
                            <Skeleton className="h-4 w-24 bg-muted" />
                        </div>
                    </div>
                    <Skeleton className="h-8 w-24 rounded-full bg-muted" />
                </div>

                {/* Bio */}
                <div className="space-y-2">
                    <Skeleton className="h-4 w-full bg-muted" />
                    <Skeleton className="h-4 w-3/4 bg-muted" />
                </div>

                {/* Meta + Stats */}
                <div className="flex flex-wrap gap-3">
                    <Skeleton className="h-4 w-24 bg-muted" />
                    <Skeleton className="h-4 w-28 bg-muted" />
                    <Skeleton className="h-4 w-24 bg-muted" />
                </div>
                <div className="flex gap-4">
                    <Skeleton className="h-4 w-20 bg-muted" />
                    <Skeleton className="h-4 w-20 bg-muted" />
                </div>
            </div>

            {/* Tabs Skeleton */}
            <div className="flex border-b border-border">
                <Skeleton className="flex-1 h-14 bg-muted/20" />
                <Skeleton className="flex-1 h-14 bg-muted/20" />
                <Skeleton className="flex-1 h-14 bg-muted/20" />
            </div>

            {/* Cards Skeleton */}
            <div className="space-y-0">
                {[1, 2].map((i) => (
                    <div
                        key={i}
                        className="flex gap-2.5 sm:gap-3 px-4 sm:px-5 py-3.5 sm:py-4 border-b border-border/60"
                    >
                        <Skeleton className="h-8 w-8 sm:h-9 sm:w-9 rounded-full bg-muted" />
                        <div className="flex-1 space-y-2">
                            <div className="flex items-center gap-2">
                                <Skeleton className="h-4 w-24 bg-muted" />
                                <Skeleton className="h-4 w-12 bg-muted" />
                            </div>
                            <Skeleton className="h-5 w-3/4 bg-muted" />
                            <Skeleton className="h-4 w-full bg-muted" />
                        </div>
                    </div>
                ))}
            </div>
        </div>
    );
}

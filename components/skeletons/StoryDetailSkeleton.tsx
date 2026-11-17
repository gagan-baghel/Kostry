import { Skeleton } from '@/components/ui/skeleton';

export function StoryDetailSkeleton() {
    return (
        <div className="flex flex-col min-h-screen pb-20 sm:pb-0">
            {/* Header */}
            <header className="sticky top-0 z-30 bg-background/80 backdrop-blur-md border-b border-border flex items-center justify-between px-3 sm:px-4 py-2 gap-4">
                <div className="flex-1 space-y-1">
                    <Skeleton className="h-5 w-20 bg-muted" />
                    <Skeleton className="h-3 w-24 bg-muted" />
                </div>
            </header>

            <div className="p-2 sm:p-4 space-y-3 sm:space-y-6">
                {/* Genre Tags */}
                <div className="flex gap-2">
                    <Skeleton className="h-5 w-16 rounded-full bg-muted" />
                    <Skeleton className="h-5 w-20 rounded-full bg-muted" />
                    <Skeleton className="h-5 w-18 rounded-full bg-muted" />
                </div>

                {/* Title */}
                <div className="space-y-2">
                    <Skeleton className="h-8 sm:h-10 w-full bg-muted" />
                    <Skeleton className="h-8 sm:h-10 w-3/4 bg-muted" />
                </div>

                {/* Description */}
                <div className="space-y-2">
                    <Skeleton className="h-4 w-full bg-muted" />
                    <Skeleton className="h-4 w-full bg-muted" />
                    <Skeleton className="h-4 w-2/3 bg-muted" />
                </div>

                {/* Author & Actions */}
                <div className="flex items-center justify-between py-2 sm:py-4 border-y border-border">
                    <div className="flex items-center gap-2 sm:gap-3">
                        <Skeleton className="h-8 w-8 sm:h-10 sm:w-10 rounded-full bg-muted" />
                        <div className="space-y-1">
                            <Skeleton className="h-4 w-24 bg-muted" />
                            <Skeleton className="h-3 w-20 bg-muted" />
                        </div>
                    </div>
                    <div className="flex gap-1 sm:gap-2">
                        <Skeleton className="h-7 w-7 sm:h-9 sm:w-9 rounded-full bg-muted" />
                        <Skeleton className="h-7 w-7 sm:h-9 sm:w-9 rounded-full bg-muted" />
                        <Skeleton className="h-7 w-7 sm:h-9 sm:w-9 rounded-full bg-muted" />
                    </div>
                </div>

                {/* Stats */}
                <div className="flex gap-4 sm:gap-6">
                    <Skeleton className="h-4 w-16 bg-muted" />
                    <Skeleton className="h-4 w-16 bg-muted" />
                    <Skeleton className="h-4 w-20 bg-muted" />
                </div>

                {/* Chapters Section */}
                <div className="space-y-2 sm:space-y-4 pt-2 sm:pt-4">
                    <div className="flex items-center justify-between">
                        <Skeleton className="h-6 w-28 bg-muted" />
                        <Skeleton className="h-8 w-32 rounded-full bg-muted" />
                    </div>

                    {/* Chapter Cards */}
                    <div className="space-y-2 sm:space-y-3">
                        {[1, 2, 3].map((i) => (
                            <div
                                key={i}
                                className="rounded-xl sm:rounded-2xl border border-border bg-card/30 p-3 sm:p-5"
                            >
                                <div className="flex items-center justify-between gap-2 sm:gap-4">
                                    <div className="space-y-1 sm:space-y-2 flex-1">
                                        <Skeleton className="h-5 w-20 rounded bg-muted" />
                                        <Skeleton className="h-5 sm:h-6 w-full bg-muted" />
                                        <Skeleton className="h-3 w-32 bg-muted" />
                                    </div>
                                    <Skeleton className="h-6 w-6 sm:h-8 sm:w-8 rounded-full bg-muted" />
                                </div>
                            </div>
                        ))}
                    </div>
                </div>
            </div>
        </div>
    );
}

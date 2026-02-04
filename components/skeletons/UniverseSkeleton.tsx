import { Skeleton } from '@/components/ui/skeleton';

export function UniverseSkeleton() {
    return (
        <div className="flex flex-col min-h-screen pb-20 sm:pb-0">
            {/* Header */}
            <header className="sticky top-0 z-30 bg-background/80 backdrop-blur-md border-b border-border flex items-center gap-3 px-3 sm:px-4 py-2">
                <Skeleton className="h-8 w-8 sm:h-9 sm:w-9 rounded-full bg-muted" />
                <div className="flex-1 space-y-1">
                    <Skeleton className="h-5 w-32 bg-muted" />
                    <Skeleton className="h-3 w-24 bg-muted" />
                </div>
            </header>

            {/* Filters */}
            <div className="border-b border-border bg-card/30 px-2 sm:px-4 py-2 sm:py-3">
                <div className="flex gap-2 sm:gap-4">
                    {[1, 2, 3, 4].map((i) => (
                        <Skeleton key={i} className="h-7 w-20 rounded-full bg-muted" />
                    ))}
                </div>
            </div>

            {/* Navigator */}
            <div className="flex-1 p-3 sm:p-6 md:p-8">
                <div className="rounded-2xl border border-border bg-card/30 p-4 sm:p-6">
                    <div className="flex items-start gap-4 sm:gap-6">
                        <Skeleton className="h-12 w-12 sm:h-14 sm:w-14 rounded-full bg-muted" />
                        <div className="flex-1 space-y-3">
                            <div className="space-y-2">
                                <Skeleton className="h-5 w-56 bg-muted" />
                                <Skeleton className="h-3 w-24 bg-muted" />
                            </div>
                            <div className="space-y-3">
                                {[1, 2, 3].map((i) => (
                                    <div key={i} className="rounded-xl border border-border bg-card/40 p-3 sm:p-4">
                                        <div className="flex items-center gap-2 mb-2">
                                            <Skeleton className="h-4 w-20 rounded bg-muted" />
                                            <Skeleton className="h-3 w-16 bg-muted" />
                                        </div>
                                        <Skeleton className="h-4 w-2/3 bg-muted" />
                                        <Skeleton className="h-3 w-24 bg-muted mt-2" />
                                    </div>
                                ))}
                            </div>
                        </div>
                    </div>
                </div>
            </div>
        </div>
    );
}

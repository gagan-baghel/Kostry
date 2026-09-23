import { Skeleton } from '@/components/ui/skeleton';

/** Reading-page placeholder: a title and a column of text lines. */
export default function Loading() {
    return (
        <div className="container mx-auto px-5 sm:px-8 py-6 sm:py-10 space-y-6">
            <Skeleton className="h-5 w-28 bg-muted" />
            <Skeleton className="h-9 w-3/4 bg-muted" />
            <div className="space-y-3 pt-4">
                {Array.from({ length: 14 }).map((_, i) => (
                    <Skeleton key={i} className={`h-4 bg-muted ${i % 5 === 4 ? 'w-2/3' : 'w-full'}`} />
                ))}
            </div>
        </div>
    );
}

import { StoryCardSkeleton } from '@/components/skeletons/StoryCardSkeleton';

// Shown the instant a link is clicked, inside the persistent shell, while the
// next page streams in. Without it, a click did nothing visible until the
// whole page had rendered on the server.
export default function Loading() {
    return <StoryCardSkeleton count={5} />;
}

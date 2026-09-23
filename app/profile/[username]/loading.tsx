import { ProfileHeaderSkeleton } from '@/components/skeletons/ProfileHeaderSkeleton';
import { StoryCardSkeleton } from '@/components/skeletons/StoryCardSkeleton';

export default function Loading() {
    return (
        <>
            <ProfileHeaderSkeleton />
            <StoryCardSkeleton count={3} />
        </>
    );
}

import { HomeContentShell } from '@/components/home/HomeContentShell';

interface HomeContentProps {
    initialStories?: any[];
    initialCursor?: string | null;
}

export function HomeContent({ initialStories, initialCursor }: HomeContentProps) {
    return (
        <HomeContentShell initialStories={initialStories} initialCursor={initialCursor} />
    );
}

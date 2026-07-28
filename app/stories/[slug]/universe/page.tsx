import type { Metadata } from 'next';
import UniverseClient from './UniverseClient';
import { getPublicStory } from '@/lib/services/StoryQueryService';
import { withSiteUrl } from '@/lib/site';

type UniversePageProps = {
    params: Promise<{ slug: string }>;
};

/**
 * Server shell so the branch map can carry story-specific metadata. Reuses the
 * cached public story read, so this adds no uncached query.
 */
export async function generateMetadata({ params }: UniversePageProps): Promise<Metadata> {
    const { slug } = await params;
    const story = await getPublicStory(slug);

    if (!story) {
        return {
            title: 'Universe not found — Kostry',
            robots: { index: false, follow: false },
        };
    }

    const title = `${story.title} — branch map | Kostry`;
    const description = `Every path through "${story.title}": mainline episodes and the alternate branches readers have written.`;
    const canonical = withSiteUrl(`/stories/${story.slug || slug}/universe`);

    return {
        title,
        description,
        alternates: { canonical },
        openGraph: {
            title,
            description,
            url: canonical,
            type: 'article',
            images: story.coverImage ? [{ url: story.coverImage }] : undefined,
        },
        twitter: {
            card: 'summary_large_image',
            title,
            description,
            images: story.coverImage ? [story.coverImage] : undefined,
        },
    };
}

export default function StoryUniversePage() {
    return <UniverseClient />;
}

'use client';

import { useParams } from 'next/navigation';
import { PrivateChapterClient } from '@/components/stories/PrivateChapterClient';

/**
 * The cached chapter page only holds public chapters and 404s the rest. A
 * pending or archived chapter is still visible to its author (and the story
 * author), so this asks the API as the signed-in user; everyone else sees
 * "Episode not found" with a real 404 status.
 */
export default function ChapterNotFound() {
    const { slug, chapterSlug } = useParams<{ slug: string; chapterSlug: string }>();
    return <PrivateChapterClient storySlug={slug} chapterSlug={chapterSlug} />;
}

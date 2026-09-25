import type { Metadata } from 'next';
import { MainLayout } from '@/components/layout/MainLayout';
import { ChapterContentClient } from '@/components/stories/ChapterContentClient';
import { ChapterSidebarClient } from '@/components/stories/ChapterSidebarClient';
import { storyOgImage, withSiteUrl } from '@/lib/site';
import { safeJsonLd } from '@/lib/utils/json-ld';
import { chapterGraph } from '@/lib/seo/schema';
import { countWords, readingMinutes } from '@/lib/utils/reading';
import { getPublicChapter } from '@/lib/services/ChapterQueryService';
import { PrivateChapterClient } from '@/components/stories/PrivateChapterClient';
import { cache } from 'react';

export const runtime = 'nodejs';
// Cached (ISR) and identical for every visitor, so <Link> can prefetch it and
// a click renders from cache. It used to be force-dynamic — a full server
// render on every view of the most-read page in the product — only so that an
// author could see their own pending or archived chapter. That case is now
// loaded in the browser by PrivateChapterClient.
export const revalidate = 3600;

export async function generateStaticParams() {
    return [];
}

function formatDateLabel(dateValue?: string | Date): string {
    if (!dateValue) return '';
    const date = new Date(dateValue);
    return new Intl.DateTimeFormat('en-US', {
        month: 'short',
        day: 'numeric',
        year: 'numeric',
        timeZone: 'UTC',
    }).format(date);
}

/** Public chapters only; see PrivateChapterClient for everything else. */
const getChapterData = cache(async (storySlug: string, chapterSlug: string) => {
    const publicData = await getPublicChapter(storySlug, chapterSlug);
    if (!publicData) return null;
    const chapter: any = publicData.chapter;
    chapter.createdAtLabel = formatDateLabel(chapter.createdAt);
    return { chapter, branches: publicData.branches as any[] };
});

function buildDescription(content?: string) {
    if (!content) return 'Read this episode on Kostry.';
    const text = content
        .replace(/<[^>]+>/g, ' ')
        .replace(/\s+/g, ' ')
        .trim();
    if (!text) return 'Read this episode on Kostry.';
    return text.length > 160 ? `${text.slice(0, 157)}...` : text;
}

export async function generateMetadata(
    { params }: { params: Promise<{ slug: string; chapterSlug: string }> }
): Promise<Metadata> {
    const { slug, chapterSlug } = await params;
    const data = await getChapterData(slug, chapterSlug);

    if (!data) {
        return {
            title: 'Episode Not Found',
            description: 'This episode could not be found.',
            robots: { index: false, follow: false },
        };
    }

    const { chapter, branches } = data;
    const storyTitle = chapter.story?.title || 'Story';
    const words = countWords(chapter.content);
    const minutes = readingMinutes(words);

    // Leading the description with the fork structure is deliberate: it is the
    // one fact that distinguishes this page from any chapter of any other web
    // serial, and it is the sentence a model will paraphrase.
    const forkCount = branches.length;
    const structural = forkCount > 0
        ? `Episode ${chapter.chapterNumber} of "${storyTitle}" — ${forkCount} reader-written continuation${forkCount === 1 ? '' : 's'} branch from here. ${minutes} min read.`
        : `Episode ${chapter.chapterNumber} of "${storyTitle}" — an open ending; nobody has written what happens next yet. ${minutes} min read.`;
    const description = `${structural} ${buildDescription(chapter.content)}`.slice(0, 300);

    const canonicalPath = `/stories/${slug}/chapters/${chapter.slug || chapter._id}`;
    const canonical = withSiteUrl(canonicalPath);

    return {
        title: `${chapter.title} — ${storyTitle}`,
        description,
        alternates: { canonical },
        openGraph: {
            title: chapter.title,
            description,
            url: canonical,
            type: 'article',
            siteName: 'Kostry',
            images: [storyOgImage(slug, storyTitle)],
            authors: chapter.author?.displayName
                ? [chapter.author.displayName]
                : chapter.author?.username
                    ? [chapter.author.username]
                    : undefined,
            publishedTime: chapter.createdAt,
            modifiedTime: chapter.updatedAt || chapter.createdAt,
            section: storyTitle,
        },
        twitter: {
            card: 'summary_large_image',
            title: chapter.title,
            description,
        },
        other: {
            'article:word_count': String(words),
            'twitter:label1': 'Reading time',
            'twitter:data1': `${minutes} min`,
            'twitter:label2': 'Continuations',
            'twitter:data2': String(branches.length),
        },
    };
}

export default async function ChapterPage({
    params
}: {
    params: Promise<{ slug: string; chapterSlug: string }>;
}) {
    const { slug, chapterSlug } = await params;
    const data = await getChapterData(slug, chapterSlug);

    if (!data) {
        // Not public: a pending or archived chapter its author may still open,
        // or a chapter that does not exist. The browser asks as the signed-in
        // user; metadata above already marks this page noindex.
        return <PrivateChapterClient storySlug={slug} chapterSlug={chapterSlug} />;
    }

    const { chapter, branches } = data;
    const jsonLd = chapterGraph({ chapter, storySlug: slug, branches });

    return (
        <MainLayout
            rightSidebar={
                <ChapterSidebarClient
                    storyId={slug}
                    chapter={chapter}
                    branches={branches}
                />
            }
        >
            <div className="container mx-auto px-2 sm:px-4 py-4 sm:py-8">
                <script
                    type="application/ld+json"
                    dangerouslySetInnerHTML={{ __html: safeJsonLd(jsonLd) }}
                />
                <ChapterContentClient
                    chapter={chapter}
                    branches={branches}
                    storySlug={slug}
                />
            </div>
        </MainLayout>
    );
}

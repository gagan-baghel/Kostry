import { notFound } from 'next/navigation';
import type { Metadata } from 'next';
import { MainLayout } from '@/components/layout/MainLayout';
import { ChapterContentClient } from '@/components/stories/ChapterContentClient';
import { ChapterSidebarClient } from '@/components/stories/ChapterSidebarClient';
import { withSiteUrl } from '@/lib/site';
import { safeJsonLd } from '@/lib/utils/json-ld';
import { headers } from 'next/headers';
import { cache } from 'react';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

function serialize<T>(value: T): T {
    return JSON.parse(JSON.stringify(value));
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

const getChapterData = cache(async (storySlug: string, chapterSlug: string, baseUrl: string, cookie: string | null) => {
    const requestHeaders = cookie ? { cookie } : undefined;
    const response = await fetch(`${baseUrl}/api/chapters/${chapterSlug}?story=${encodeURIComponent(storySlug)}`, {
        cache: 'no-store',
        headers: requestHeaders,
    });
    if (!response.ok) {
        return null;
    }
    const data = await response.json();
    if (!data?.chapter) return null;

    const chapterSerialized: any = serialize(data.chapter);
    chapterSerialized.createdAtLabel = formatDateLabel(chapterSerialized.createdAt);

    return {
        chapter: chapterSerialized,
        branches: serialize(data.children || []),
    };
});

async function getRequestContext() {
    const headerStore = await headers();
    const host = headerStore.get('x-forwarded-host') || headerStore.get('host');
    const proto = headerStore.get('x-forwarded-proto') || 'http';
    const baseUrl = host ? `${proto}://${host}` : '';
    const cookie = headerStore.get('cookie');
    return { baseUrl, cookie };
}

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
    const { baseUrl, cookie } = await getRequestContext();
    const data = await getChapterData(slug, chapterSlug, baseUrl, cookie);

    if (!data) {
        return {
            title: 'Episode Not Found',
            description: 'This episode could not be found.',
        };
    }

    const { chapter } = data;
    const description = buildDescription(chapter.content);
    const canonicalPath = `/stories/${slug}/chapters/${chapter.slug || chapter._id}`;
    const canonical = withSiteUrl(canonicalPath);

    return {
        title: `${chapter.title} — ${chapter.story?.title || 'Story'}`,
        description,
        alternates: {
            canonical,
        },
        openGraph: {
            title: chapter.title,
            description,
            url: canonical,
            type: 'article',
            siteName: 'Kostry',
            authors: chapter.author?.displayName
                ? [chapter.author.displayName]
                : chapter.author?.username
                    ? [chapter.author.username]
                    : undefined,
            publishedTime: chapter.createdAt,
            modifiedTime: chapter.updatedAt || chapter.createdAt,
            section: chapter.story?.title || undefined,
        },
        twitter: {
            card: 'summary_large_image',
            title: chapter.title,
            description,
        },
    };
}

export default async function ChapterPage({
    params
}: {
    params: Promise<{ slug: string; chapterSlug: string }>;
}) {
    const { slug, chapterSlug } = await params;
    const { baseUrl, cookie } = await getRequestContext();
    const data = await getChapterData(slug, chapterSlug, baseUrl, cookie);

    if (!data) {
        notFound();
    }

    const { chapter, branches } = data;

    const canonicalPath = `/stories/${slug}/chapters/${chapter.slug || chapter._id}`;
    const canonicalUrl = withSiteUrl(canonicalPath);

    const jsonLd = {
        '@context': 'https://schema.org',
        '@type': 'Article',
        headline: chapter.title,
        author: {
            '@type': 'Person',
            name: chapter.author?.displayName || chapter.author?.username || 'Author',
        },
        datePublished: chapter.createdAt,
        dateModified: chapter.updatedAt || chapter.createdAt,
        mainEntityOfPage: canonicalUrl,
        isPartOf: chapter.story?.title ? {
            '@type': 'CreativeWork',
            name: chapter.story.title,
            url: withSiteUrl(`/stories/${chapter.story.slug || chapter.story._id}`)
        } : undefined,
        url: canonicalUrl,
    };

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

import { notFound } from 'next/navigation';
import type { Metadata } from 'next';
import { MainLayout } from '@/components/layout/MainLayout';
import { ChapterContentClient } from '@/components/stories/ChapterContentClient';
import { ChapterSidebarClient } from '@/components/stories/ChapterSidebarClient';
import connectDB from '@/lib/mongodb';
import Chapter from '@/lib/models/Chapter';
import { isValidObjectId } from 'mongoose';
import { withSiteUrl } from '@/lib/site';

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

async function getChapterData(chapterSlug: string) {
    await connectDB();

    const query = isValidObjectId(chapterSlug)
        ? { _id: chapterSlug }
        : { slug: chapterSlug };

    const chapter = await Chapter.findOne(query)
        .select('story author branchOwner parentChapter title slug content chapterNumber baseChapterNumber branchType stats createdAt updatedAt')
        .populate('author', 'username displayName avatar')
        .populate('branchOwner', 'username displayName')
        .populate('parentChapter', 'title slug _id chapterNumber')
        .populate({
            path: 'story',
            select: 'title slug author',
            populate: { path: 'author', select: '_id username displayName' }
        })
        .lean();

    if (!chapter) return null;

    const branches = await Chapter.find({
        parentChapter: chapter._id,
        branchType: { $in: ['canonical', 'fanfiction'] }
    })
        .select('title slug chapterNumber branchType author createdAt')
        .populate('author', 'username displayName avatar')
        .sort({ branchType: 1, branchId: 1 })
        .lean();

    const chapterSerialized: any = serialize(chapter);
    chapterSerialized.createdAtLabel = formatDateLabel(chapterSerialized.createdAt);

    return { chapter: chapterSerialized, branches: serialize(branches) };
}

function buildDescription(content?: string) {
    if (!content) return 'Read this chapter on Kostry.';
    const text = content
        .replace(/<[^>]+>/g, ' ')
        .replace(/\s+/g, ' ')
        .trim();
    if (!text) return 'Read this chapter on Kostry.';
    return text.length > 160 ? `${text.slice(0, 157)}...` : text;
}

export async function generateMetadata(
    { params }: { params: Promise<{ slug: string; chapterSlug: string }> }
): Promise<Metadata> {
    const { slug, chapterSlug } = await params;
    const data = await getChapterData(chapterSlug);

    if (!data) {
        return {
            title: 'Chapter Not Found',
            description: 'This chapter could not be found.',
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
            canonical: canonicalPath,
        },
        openGraph: {
            title: chapter.title,
            description,
            url: canonical,
            type: 'article',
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
    const data = await getChapterData(chapterSlug);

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
                    // eslint-disable-next-line react/no-danger
                    dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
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

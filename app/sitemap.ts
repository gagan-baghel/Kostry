import type { MetadataRoute } from 'next';
import { headers } from 'next/headers';
import connectDB from '@/lib/mongodb';
import Chapter from '@/lib/models/Chapter';
import Story from '@/lib/models/Story';
import { getSiteUrl } from '@/lib/site';

const getBaseUrl = async () => {
    const headerList = await headers();
    const host = headerList.get('host');
    const proto = headerList.get('x-forwarded-proto') || 'https';
    return host ? `${proto}://${host}` : getSiteUrl();
};

const withBaseUrl = async (path: string) => {
    const base = (await getBaseUrl()).replace(/\/+$/, '');
    if (!path.startsWith('/')) {
        return `${base}/${path}`;
    }
    return `${base}${path}`;
};

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
    const entries: MetadataRoute.Sitemap = [];
    const now = new Date();

    // Always include stable public routes.
    for (const path of ['/', '/explore']) {
        entries.push({
            url: await withBaseUrl(path),
            lastModified: now,
        });
    }

    // In CI/build environments without DB config, return static routes only.
    if (!process.env.MONGODB_URI) {
        return entries;
    }

    let stories: any[] = [];
    let chapters: any[] = [];
    try {
        await connectDB();
        [stories, chapters] = await Promise.all([
            Story.find({ status: 'published' })
                .select('slug updatedAt createdAt')
                .lean(),
            Chapter.find({ branchType: { $in: ['canonical', 'fanfiction'] }, isArchived: { $ne: true } })
                .select('slug story updatedAt createdAt')
                .populate({
                    path: 'story',
                    select: 'slug status',
                })
                .lean()
        ]);
    } catch (error) {
        // Keep sitemap generation resilient; fallback to static routes — but log
        // it, since a silently shrinking sitemap is an invisible SEO regression.
        console.error('sitemap generation failed, returning static routes only:', error);
        return entries;
    }

    for (const story of stories) {
        const path = `/stories/${story.slug || story._id}`;
        entries.push({
            url: await withBaseUrl(path),
            lastModified: story.updatedAt || story.createdAt || new Date(),
        });
    }

    for (const chapter of chapters) {
        const story: any = chapter.story;
        if (!story || story.status !== 'published') continue;

        const chapterSlug = chapter.slug || chapter._id?.toString();
        if (!chapterSlug) continue;

        const path = `/stories/${story.slug || story._id}/chapters/${chapterSlug}`;
        entries.push({
            url: await withBaseUrl(path),
            lastModified: chapter.updatedAt || chapter.createdAt || new Date(),
        });
    }

    return entries;
}

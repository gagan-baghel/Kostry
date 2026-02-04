import type { MetadataRoute } from 'next';
import connectDB from '@/lib/mongodb';
import Chapter from '@/lib/models/Chapter';
import Story from '@/lib/models/Story';
import { withSiteUrl } from '@/lib/site';

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
    await connectDB();

    const [stories, chapters] = await Promise.all([
        Story.find({ status: 'published' })
            .select('slug updatedAt createdAt')
            .lean(),
        Chapter.find({ branchType: { $ne: 'rejected' } })
            .select('slug story updatedAt createdAt')
            .populate({
                path: 'story',
                select: 'slug status',
            })
            .lean()
    ]);

    const entries: MetadataRoute.Sitemap = [];

    for (const story of stories) {
        const path = `/stories/${story.slug || story._id}`;
        entries.push({
            url: withSiteUrl(path),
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
            url: withSiteUrl(path),
            lastModified: chapter.updatedAt || chapter.createdAt || new Date(),
        });
    }

    return entries;
}

import { unstable_cache } from 'next/cache';
import { toPlain } from '@/lib/utils/to-plain';
import connectDB from '@/lib/mongodb';
import Story from '@/lib/models/Story';
import Chapter from '@/lib/models/Chapter';
// Registers the User schema so .populate('author') works in this module.
import '@/lib/models/User';
import { PUBLIC_AUTHOR_SELECT, sanitizePublicAuthor, type ChapterAnonymization } from '@/lib/utils/anonymization';
import type { Types } from 'mongoose';
import { CATALOG_TAG } from '@/lib/cache-tags';

/**
 * Corpus-wide reads: the genre hubs, the sitemap shards, and the feed.
 *
 * These are the surfaces a crawler uses to find content that is not linked
 * from the first screen of the home page. Before this existed, everything
 * deeper than the fold was reachable only through client-side infinite scroll,
 * which crawlers do not execute — so the reachable link graph was two entry
 * pages and whatever happened to render above the fold.
 *
 * Every read here is cached and tagged `catalog`, so a publish invalidates all
 * of them at once rather than each waiting out its own TTL.
 */

const CATALOG_REVALIDATE = 900;
export const SITEMAP_PAGE_SIZE = 5000;

function cachedCatalog<T>(keyParts: string[], loader: () => Promise<T>) {
    return unstable_cache(loader, ['catalog', ...keyParts], {
        revalidate: CATALOG_REVALIDATE,
        tags: [CATALOG_TAG],
    })();
}

// ---------------------------------------------------------------------------
// Genres — the crawl frontier
// ---------------------------------------------------------------------------

/** Slugified genre, so `/genres/science-fiction` resolves `Science Fiction`. */
export function genreSlug(genre: string): string {
    return genre
        .trim()
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-+|-+$/g, '');
}

export function getGenres() {
    return cachedCatalog(['genres'], async () => {
        await connectDB();
        const rows = await Story.aggregate<{ _id: unknown; count: number; totalReads?: number; lastUpdated?: Date }>([
            { $match: { status: 'published' } },
            {
                $group: {
                    _id: '$genre',
                    count: { $sum: 1 },
                    totalReads: { $sum: '$stats.totalReads' },
                    lastUpdated: { $max: '$updatedAt' },
                },
            },
            { $sort: { count: -1 } },
        ]);

        return toPlain(
            rows
                .flatMap((row) => (typeof row._id === 'string' && row._id.trim() ? [{ ...row, _id: row._id }] : []))
                .map((row) => ({
                    genre: row._id.trim(),
                    slug: genreSlug(row._id),
                    count: row.count,
                    totalReads: row.totalReads || 0,
                    lastUpdated: row.lastUpdated || null,
                })),
        );
    });
}

export function getStoriesByGenre(slug: string) {
    return cachedCatalog(['genre-stories', slug], async () => {
        await connectDB();
        // Genre is stored as free text, so resolve the slug back to the stored
        // spelling rather than assuming a canonical casing.
        const all = await Story.distinct('genre', { status: 'published' });
        const matched = (all as string[]).filter((g) => typeof g === 'string' && genreSlug(g) === slug);
        if (matched.length === 0) return null;

        const stories = await Story.find({ status: 'published', genre: { $in: matched } })
            .select('title slug description genre tags stats createdAt updatedAt author')
            .populate('author', PUBLIC_AUTHOR_SELECT)
            .sort({ 'stats.totalLikes': -1, 'stats.totalReads': -1, createdAt: -1 })
            .limit(200)
            .lean();

        return toPlain({
            genre: matched[0],
            stories: stories.map((story) => ({
                ...story,
                author: sanitizePublicAuthor(story.author),
            })),
        });
    });
}

// ---------------------------------------------------------------------------
// Sitemap shards
// ---------------------------------------------------------------------------

/**
 * The old sitemap ran an unbounded `Story.find()` plus an unbounded
 * `Chapter.find()` with a populate, on every request, assembling one document
 * in memory. That is fine at a thousand chapters and fails silently at fifty
 * thousand — past the protocol's 50,000-URL ceiling the whole route degraded
 * to the two static routes, still returning a valid 200. These counts drive
 * the shard index instead.
 */
export function getSitemapCounts() {
    return cachedCatalog(['sitemap-counts'], async () => {
        await connectDB();
        const [stories, chapters] = await Promise.all([
            Story.countDocuments({ status: 'published' }),
            Chapter.countDocuments({ branchType: { $in: ['canonical', 'fanfiction'] }, isArchived: { $ne: true } }),
        ]);
        return { stories, chapters };
    });
}

export function getSitemapStories(page: number) {
    return cachedCatalog(['sitemap-stories', String(page)], async () => {
        await connectDB();
        const stories = await Story.find({ status: 'published' })
            .select('slug updatedAt createdAt')
            .sort({ _id: 1 })
            .skip(page * SITEMAP_PAGE_SIZE)
            .limit(SITEMAP_PAGE_SIZE)
            .lean();
        return toPlain(stories);
    });
}

/**
 * Chapters joined to their story via aggregation rather than `populate`.
 *
 * `populate` issues a second query and hydrates a document per chapter; at
 * sitemap scale that was the dominant cost. `$lookup` keeps it to one pipeline
 * and returns only the two fields the URL needs.
 */
export function getSitemapChapters(page: number) {
    return cachedCatalog(['sitemap-chapters', String(page)], async () => {
        await connectDB();
        const rows = await Chapter.aggregate<{
            _id: Types.ObjectId;
            slug: string;
            updatedAt: Date;
            createdAt: Date;
            storySlug: string;
        }>([
            { $match: { branchType: { $in: ['canonical', 'fanfiction'] }, isArchived: { $ne: true } } },
            { $sort: { _id: 1 } },
            { $skip: page * SITEMAP_PAGE_SIZE },
            { $limit: SITEMAP_PAGE_SIZE },
            {
                $lookup: {
                    from: 'stories',
                    localField: 'story',
                    foreignField: '_id',
                    pipeline: [{ $match: { status: 'published' } }, { $project: { slug: 1 } }],
                    as: 'storyDoc',
                },
            },
            { $unwind: '$storyDoc' },
            { $project: { slug: 1, updatedAt: 1, createdAt: 1, storySlug: '$storyDoc.slug' } },
        ]);
        return toPlain(rows);
    });
}

// ---------------------------------------------------------------------------
// Feed — the freshness channel
// ---------------------------------------------------------------------------

/**
 * Most-recent published chapters across the whole site.
 *
 * Freshness was previously signalled only by `lastModified` inside the sitemap,
 * observed only if a crawler chose to re-fetch it. A collaborative platform
 * whose core promise is that stories keep growing read as static.
 */
type RecentChapterRow = {
    _id: Types.ObjectId;
    title: string;
    slug: string;
    content: string;
    chapterNumber: string;
    branchType: 'canonical' | 'fanfiction';
    createdAt: Date;
    storySlug: string;
    storyTitle: string;
    storyGenre: string;
    author?: unknown;
    anonymization?: ChapterAnonymization;
};

export function getRecentChapters(limit = 50) {
    return cachedCatalog(['recent-chapters', String(limit)], async () => {
        await connectDB();
        const rows = await Chapter.aggregate<RecentChapterRow>([
            { $match: { branchType: { $in: ['canonical', 'fanfiction'] }, isArchived: { $ne: true } } },
            { $sort: { createdAt: -1 } },
            { $limit: limit },
            {
                $lookup: {
                    from: 'stories',
                    localField: 'story',
                    foreignField: '_id',
                    pipeline: [{ $match: { status: 'published' } }, { $project: { slug: 1, title: 1, genre: 1 } }],
                    as: 'storyDoc',
                },
            },
            { $unwind: '$storyDoc' },
            {
                $lookup: {
                    from: 'users',
                    localField: 'author',
                    foreignField: '_id',
                    pipeline: [
                        { $project: { username: 1, displayName: 1, avatar: 1, moderation: 1, role: 1, visibility: 1 } },
                    ],
                    as: 'authorDoc',
                },
            },
            {
                $project: {
                    title: 1,
                    slug: 1,
                    content: 1,
                    chapterNumber: 1,
                    branchType: 1,
                    createdAt: 1,
                    storySlug: '$storyDoc.slug',
                    storyTitle: '$storyDoc.title',
                    storyGenre: '$storyDoc.genre',
                    author: { $arrayElemAt: ['$authorDoc', 0] },
                    anonymization: 1,
                },
            },
        ]);

        return toPlain(
            rows.map((row) => ({
                ...row,
                author: sanitizePublicAuthor(row.author, row.anonymization),
            })),
        );
    });
}

/** Small corpus summary used by llms.txt and the About page. */
export function getCorpusSummary() {
    return cachedCatalog(['corpus-summary'], async () => {
        await connectDB();
        const [stories, canonical, alternate] = await Promise.all([
            Story.countDocuments({ status: 'published' }),
            Chapter.countDocuments({ branchType: 'canonical', isArchived: { $ne: true } }),
            Chapter.countDocuments({ branchType: 'fanfiction', isArchived: { $ne: true } }),
        ]);
        return { stories, canonical, alternate, chapters: canonical + alternate };
    });
}

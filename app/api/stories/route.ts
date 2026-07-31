// File: app/api/stories/route.ts
// Purpose: Provides GET for listing stories with pagination, filters, and engagement status; POST for creating a new story.
// Working: Handles query params, authentication, builds query, fetches stories with author info, and attaches like/bookmark status for logged-in users.
// Used by: Frontend story feed and story creation pages.

import { NextRequest, NextResponse } from 'next/server';
import mongoose, { Types } from 'mongoose';
import connectDB from '@/lib/mongodb';
import Story from '@/lib/models/Story';
import { getAuthUser } from '@/lib/middleware/auth';
import { EngagementService } from '@/lib/services/EngagementService';
import { escapeRegExp } from '@/lib/api/validation';
import { handleApiError } from '@/lib/api/handle-api-error';
import { revalidateStory } from '@/lib/cache-tags';
import { normalizeUnicode } from '@/lib/utils/unicode';
import { storyCreateSchema } from '@/lib/api/schemas';
import { checkRateLimit } from '@/lib/rate-limit';
import { getPublicUserVisibilityFilter, sanitizePublicAuthor } from '@/lib/utils/anonymization';

const PUBLIC_STORY_AUTHOR_SELECT = 'username displayName avatar moderation role visibility';

export async function GET(request: NextRequest) {
    try {
        const rate = await checkRateLimit(request, {
            key: 'stories:list',
            limit: 120,
            windowMs: 60_000,
        });
        if (!rate.allowed) {
            const retryAfter = Math.max(1, Math.ceil((rate.resetAt - Date.now()) / 1000));
            return NextResponse.json(
                { error: 'Too many requests. Please slow down.' },
                { status: 429, headers: { 'Retry-After': String(retryAfter) } }
            );
        }

        await connectDB();

        const { searchParams } = new URL(request.url);
        const requestedPage = parseInt(searchParams.get('page') || '1', 10);
        const requestedLimit = parseInt(searchParams.get('limit') || '20', 10);
        const page = Number.isFinite(requestedPage) ? Math.max(requestedPage, 1) : 1;
        const limit = Number.isFinite(requestedLimit) ? Math.min(Math.max(requestedLimit, 1), 50) : 20;
        const cursor = searchParams.get('cursor');
        const genre = searchParams.get('genre');
        const author = searchParams.get('author');
        const search = searchParams.get('search');

        const skip = (page - 1) * limit;

        // Build query
        const query: any = { status: 'published' };

        if (genre) {
            query.genre = genre;
        }

        if (author) {
            const normalizedAuthor = author.trim();
            const User = (await import('@/lib/models/User')).default;
            const authorLookups: any[] = [];

            if (normalizedAuthor) {
                authorLookups.push({
                    username: { $regex: new RegExp(`^${escapeRegExp(normalizedAuthor)}$`, 'i') }
                });
            }

            if (Types.ObjectId.isValid(normalizedAuthor)) {
                authorLookups.push({ _id: new Types.ObjectId(normalizedAuthor) });
            }

            if (authorLookups.length === 0) {
                query._id = { $exists: false };
            } else {
                const authorUser = await User.findOne({
                    ...getPublicUserVisibilityFilter(),
                    $or: authorLookups,
                }).select('_id').lean();

                if (authorUser?._id) {
                    query.author = authorUser._id;
                } else {
                    query._id = { $exists: false };
                }
            }
        }

        let fallbackRegexQuery: any = null;
        let usedTextSearch = false;
        if (search) {
            const normalizedSearch = search.trim();
            const escapedSearch = normalizedSearch.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
            const searchRegex = new RegExp(escapedSearch, 'i');
            if (normalizedSearch.length >= 2) {
                // Prefer text index for performance
                usedTextSearch = true;
                query.$text = { $search: normalizedSearch };
                fallbackRegexQuery = { ...query };
                delete (fallbackRegexQuery as any).$text;
                fallbackRegexQuery.$or = [
                    { title: { $regex: searchRegex } },
                    { description: { $regex: searchRegex } }
                ];
            } else {
                // Fallback to regex for very short queries
                query.$or = [
                    { title: { $regex: searchRegex } },
                    { description: { $regex: searchRegex } }
                ];
            }
        }

        // Check authentication for following feed and engagement status
        const user = await getAuthUser(request);

        // Special handling for "following" sort/filter
        const sort = searchParams.get('sort');
        if (sort === 'following') {
            if (user) {
                const Follow = (await import('@/lib/models/Follow')).default;
                const followingDocs = await Follow.find({ follower: user._id }).select('following').lean();
                const followingIds = followingDocs.map((doc: any) => doc.following);
                if (followingIds.length > 0) {
                    query.author = { $in: followingIds };
                } else {
                    query._id = { $exists: false };
                }
            } else {
                query._id = { $exists: false };
            }
        }

        const withIdTiebreaker = (order: Record<string, 1 | -1>): Record<string, 1 | -1> => {
            if (Object.prototype.hasOwnProperty.call(order, '_id')) {
                return order;
            }
            return { ...order, _id: -1 as -1 };
        };

        // Sorting options (deterministic with _id tiebreaker)
        let sortOrder: Record<string, 1 | -1> = withIdTiebreaker({ createdAt: -1 });
        if (sort === 'popular') {
            sortOrder = withIdTiebreaker({ 'stats.totalLikes': -1, createdAt: -1 });
        } else if (sort === 'new') {
            sortOrder = withIdTiebreaker({ createdAt: -1 });
        } else if (sort === 'trending') {
            sortOrder = withIdTiebreaker({ 'stats.totalLikes': -1, 'stats.totalReads': -1, createdAt: -1 });
        } else if (sort === 'following') {
            sortOrder = withIdTiebreaker({ createdAt: -1 });
        }

        const sortFields = Object.entries(sortOrder).map(([field, dir]) => ({ field, dir }));
        const hasIdSort = sortFields.some(({ field }) => field === '_id');

        const parseCursor = (raw: string | null) => {
            if (!raw) return null;
            try {
                const decoded = Buffer.from(raw, 'base64url').toString('utf8');
                return JSON.parse(decoded) as { values: Record<string, any>; _id: string };
            } catch {
                return null;
            }
        };

        const cursorData = parseCursor(cursor);

        const normalizeCursorValue = (field: string, value: any) => {
            if (field === 'createdAt' && typeof value === 'string') {
                return new Date(value);
            }
            if (field === '_id' && typeof value === 'string' && Types.ObjectId.isValid(value)) {
                return new Types.ObjectId(value);
            }
            return value;
        };

        const buildCursorFilter = () => {
            if (!cursorData) return null;
            const or: any[] = [];
            let prefix: Record<string, any> = {};
            for (const { field, dir } of sortFields) {
                if (!(field in cursorData.values)) {
                    return null;
                }
                const cursorValue = normalizeCursorValue(field, cursorData.values[field]);
                const cmp = dir === -1 ? '$lt' : '$gt';
                or.push({
                    ...prefix,
                    [field]: { [cmp]: cursorValue }
                });
                prefix = { ...prefix, [field]: cursorValue };
            }
            if (!hasIdSort) {
                const lastDir = sortFields[sortFields.length - 1]?.dir ?? -1;
                const idCmp = lastDir === -1 ? '$lt' : '$gt';
                or.push({
                    ...prefix,
                    _id: { [idCmp]: cursorData._id }
                });
            }
            return { $or: or };
        };

        const cursorFilter = buildCursorFilter();

        // Merge cursor filter into the base query using $and to avoid clobbering
        // existing $or clauses (e.g. from text-search fallback).
        const buildFinalQuery = (base: any) =>
            cursorFilter ? { $and: [base, cursorFilter] } : base;

        const finalQuery = buildFinalQuery(query);

        // PERFORMANCE: Run queries in parallel with field selection
        let [stories, total] = await Promise.all([
            Story.find(finalQuery)
                .select('title slug description genre tags stats createdAt author')
                .populate('author', PUBLIC_STORY_AUTHOR_SELECT)
                .sort(sortOrder)
                .skip(cursorData ? 0 : skip)
                .limit(limit)
                .lean(),
            Story.countDocuments(query)
        ]);

        if (usedTextSearch && stories.length === 0 && fallbackRegexQuery) {
            const finalFallbackQuery = buildFinalQuery(fallbackRegexQuery);
            [stories, total] = await Promise.all([
                Story.find(finalFallbackQuery)
                    .select('title slug description genre tags stats createdAt author')
                    .populate('author', PUBLIC_STORY_AUTHOR_SELECT)
                    .sort(sortOrder)
                    .skip(cursorData ? 0 : skip)
                    .limit(limit)
                    .lean(),
                Story.countDocuments(fallbackRegexQuery)
            ]);
        }

        stories = stories.map((story: any) => ({
            ...story,
            author: sanitizePublicAuthor(story.author),
        }));

        // PERFORMANCE: Batch check engagement status if user is logged in
        // This is the SINGLE SOURCE OF TRUTH for feed engagement data.
        // By batching likes and bookmarks here, we prevent N+1 queries (2N extra requests).
        // Frontend components MUST use this data and skip individual /api/likes/check calls.
        if (user && stories.length > 0) {
            const storyIds = stories.map(s => s._id.toString());
            const flags = await EngagementService.getEngagementFlags(
                user._id.toString(),
                'story',
                storyIds
            );

            stories.forEach((story: any) => {
                story.isLiked = flags.liked.has(story._id.toString());
                story.isBookmarked = flags.bookmarked.has(story._id.toString());
            });
        } else {
            // For unauthenticated users, explicitly set engagement fields to false
            // This prevents undefined values that could trigger client-side fetches
            stories.forEach((story: any) => {
                story.isLiked = false;
                story.isBookmarked = false;
            });
        }

        const headers = user
            ? {
                'Cache-Control': 'private, no-store',
                'Vary': 'Cookie',
            }
            : {
                // PERFORMANCE: Public cache for unauthenticated users
                'Cache-Control': 'public, s-maxage=60, stale-while-revalidate=60',
                'Vary': 'Cookie',
            };

        const getValueByPath = (obj: any, path: string) => {
            return path.split('.').reduce((acc, key) => (acc ? acc[key] : undefined), obj);
        };

        const nextCursor = stories.length === limit
            ? Buffer.from(JSON.stringify({
                values: sortFields.reduce((acc: Record<string, any>, { field }) => {
                    const last = stories[stories.length - 1] as any;
                    const value = getValueByPath(last, field);
                    if (field === '_id' && value) {
                        acc[field] = value.toString();
                    } else {
                        acc[field] = value instanceof Date ? value.toISOString() : value;
                    }
                    return acc;
                }, {}),
                _id: (stories[stories.length - 1] as any)._id.toString()
            })).toString('base64url')
            : null;

        return NextResponse.json({
            stories,
            pagination: {
                page,
                limit,
                total,
                totalPages: Math.ceil(total / limit),
                nextCursor,
            },
        }, {
            headers,
        });
    } catch (error: any) {
        console.error('Get stories error:', error);
        return NextResponse.json(
            { error: 'Failed to fetch stories' },
            { status: 500 }
        );
    }
}

export async function POST(request: NextRequest) {
    try {
        const rate = await checkRateLimit(request, {
            key: 'stories:create',
            limit: 10,
            windowMs: 60_000,
        });
        if (!rate.allowed) {
            const retryAfter = Math.max(1, Math.ceil((rate.resetAt - Date.now()) / 1000));
            return NextResponse.json(
                { error: 'Too many story submissions. Please slow down.' },
                { status: 429, headers: { 'Retry-After': String(retryAfter) } }
            );
        }

        await connectDB();

        const user = await getAuthUser(request);
        if (!user) {
            return NextResponse.json(
                { error: 'Authentication required' },
                { status: 401 }
            );
        }

        const body = await request.json();
        const validation = storyCreateSchema.safeParse({
            title: typeof body?.title === 'string' ? normalizeUnicode(body.title) : body?.title,
            description: typeof body?.description === 'string' ? normalizeUnicode(body.description) : body?.description,
            chapterTitle: typeof body?.chapterTitle === 'string' ? normalizeUnicode(body.chapterTitle) : body?.chapterTitle,
            chapterContent: typeof body?.chapterContent === 'string' ? normalizeUnicode(body.chapterContent) : body?.chapterContent,
            genre: body?.genre,
            coverImage: body?.coverImage,
            tags: body?.tags,
        });

        if (!validation.success) {
            const firstIssue = validation.error.issues[0];
            return NextResponse.json(
                { error: firstIssue?.message || 'Invalid request body' },
                { status: 400 }
            );
        }

        const { title, description, chapterTitle, chapterContent, genre, coverImage, tags } = validation.data;
        const safeGenre = genre || 'General';
        const safeTags = tags ?? [];

        const { slugify } = await import('@/lib/utils/slugify');
        const baseStorySlug = slugify(title);
        const baseChapterSlug = slugify(chapterTitle);
        const Chapter = (await import('@/lib/models/Chapter')).default;

        const MAX_SLUG_ATTEMPTS = 10;
        let createdStoryId: mongoose.Types.ObjectId | null = null;

        for (let attempt = 0; attempt < MAX_SLUG_ATTEMPTS; attempt += 1) {
            const storySlug = attempt === 0 ? baseStorySlug : `${baseStorySlug}-${attempt}`;
            const session = await mongoose.startSession();

            try {
                await session.withTransaction(async () => {
                    const existingStory = await Story.findOne({ slug: storySlug })
                        .select('_id')
                        .session(session)
                        .lean();
                    if (existingStory) {
                        const err = new Error('Story slug already exists');
                        (err as Error & { code?: string }).code = 'SLUG_EXISTS';
                        throw err;
                    }

                    const [storyDoc] = await Story.create([{
                        title,
                        slug: storySlug,
                        description,
                        author: user._id,
                        genre: safeGenre,
                        coverImage,
                        status: 'published',
                        tags: safeTags,
                        stats: {
                            totalChapters: 1,
                            totalBranches: 1,
                            totalReads: 0,
                            totalLikes: 0
                        }
                    }], { session });

                    const chapterSlug = `${storySlug}-${baseChapterSlug}`;
                    await Chapter.create([{
                        story: storyDoc._id,
                        author: user._id,
                        title: chapterTitle,
                        slug: chapterSlug,
                        content: chapterContent,
                        chapterNumber: '1',
                        baseChapterNumber: 1,
                        branchId: '1',
                        branchType: 'canonical',
                        branchOwner: user._id,
                        parentChapter: null,
                    }], { session });

                    createdStoryId = storyDoc._id as mongoose.Types.ObjectId;
                });

                break;
            } catch (error: unknown) {
                const err = error as { code?: number | string };
                if ((err.code === 'SLUG_EXISTS' || err.code === 11000) && attempt < MAX_SLUG_ATTEMPTS - 1) {
                    continue;
                }
                throw error;
            } finally {
                await session.endSession();
            }
        }

        if (!createdStoryId) {
            return NextResponse.json(
                { error: 'Failed to allocate a unique story slug. Please try again.' },
                { status: 409 }
            );
        }

        const populatedStory = await Story.findById(createdStoryId)
            .populate('author', 'username displayName avatar')
            .lean();

        // A new published story changes the genre hubs, the sitemap and the
        // feed, all of which are cached under the catalog tag.
        revalidateStory({
            storyId: String(createdStoryId),
            storySlug: (populatedStory as any)?.slug,
        });

        return NextResponse.json(
            { story: populatedStory },
            { status: 201 }
        );

    } catch (error: any) {
        console.error('Create story error:', error);
        return handleApiError(error, 'Failed to create story');
    }
}

// File: app/api/stories/route.ts
// Purpose: Provides GET for listing stories with pagination, filters, and engagement status; POST for creating a new story.
// Working: Handles query params, authentication, builds query, fetches stories with author info, and attaches like/bookmark status for logged-in users.
// Used by: Frontend story feed and story creation pages.

import { NextRequest, NextResponse } from 'next/server';
import { Types } from 'mongoose';
import connectDB from '@/lib/mongodb';
import Story from '@/lib/models/Story';
import { getAuthUser } from '@/lib/middleware/auth';
import { EngagementService } from '@/lib/services/EngagementService';
import { handleApiError } from '@/lib/api/handle-api-error';
import { normalizeUnicode } from '@/lib/utils/unicode';
import { validateStringArray, validateStringField } from '@/lib/api/validation';
import { checkRateLimit } from '@/lib/rate-limit';

export async function GET(request: NextRequest) {
    try {
        await connectDB();

        const { searchParams } = new URL(request.url);
        const page = parseInt(searchParams.get('page') || '1');
        const limit = parseInt(searchParams.get('limit') || '20');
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

        // PERFORMANCE: Canonicalize author to ensure stable cache keys
        let resolvedAuthorId: string | null = null;

        if (author) {
            const User = (await import('@/lib/models/User')).default;
            const authorUser = await User.findOne({ username: author }).select('_id').lean();

            if (authorUser) {
                resolvedAuthorId = authorUser._id.toString();
            } else if (author.match(/^[0-9a-fA-F]{24}$/)) {
                resolvedAuthorId = author;
            } else {
                resolvedAuthorId = '__invalid__';
            }

            query.author = resolvedAuthorId;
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

        // PERFORMANCE: Run queries in parallel with field selection
        let [stories, total] = await Promise.all([
            Story.find(query)
                .select('title slug description genre tags stats createdAt author')
                .populate('author', 'username displayName avatar')
                .sort(sortOrder)
                .skip(cursorData ? 0 : skip)
                .find(cursorFilter ? cursorFilter : {})
                .limit(limit)
                .lean(),
            Story.countDocuments(query)
        ]);

        if (usedTextSearch && stories.length === 0 && fallbackRegexQuery) {
            [stories, total] = await Promise.all([
                Story.find(fallbackRegexQuery)
                    .select('title slug description genre tags stats createdAt author')
                    .populate('author', 'username displayName avatar')
                    .sort(sortOrder)
                    .skip(cursorData ? 0 : skip)
                    .find(cursorFilter ? cursorFilter : {})
                    .limit(limit)
                    .lean(),
                Story.countDocuments(fallbackRegexQuery)
            ]);
        }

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
        const { title, description, genre, coverImage, chapterTitle, chapterContent, tags } = body;
        const normalizedTitle = typeof title === 'string' ? normalizeUnicode(title) : title;
        const normalizedDescription = typeof description === 'string' ? normalizeUnicode(description) : description;
        const normalizedChapterTitle = typeof chapterTitle === 'string' ? normalizeUnicode(chapterTitle) : chapterTitle;
        const normalizedChapterContent = typeof chapterContent === 'string' ? normalizeUnicode(chapterContent) : chapterContent;

        // Validation
        const titleCheck = validateStringField(normalizedTitle, { field: 'Title', max: 200 });
        if (!titleCheck.ok) {
            return NextResponse.json({ error: titleCheck.error }, { status: 400 });
        }
        const descriptionCheck = validateStringField(normalizedDescription, { field: 'Description', max: 2000 });
        if (!descriptionCheck.ok) {
            return NextResponse.json({ error: descriptionCheck.error }, { status: 400 });
        }
        const chapterTitleCheck = validateStringField(normalizedChapterTitle, { field: 'Chapter title', max: 200 });
        if (!chapterTitleCheck.ok) {
            return NextResponse.json({ error: chapterTitleCheck.error }, { status: 400 });
        }
        const chapterContentCheck = validateStringField(normalizedChapterContent, { field: 'Chapter content', max: 20000 });
        if (!chapterContentCheck.ok) {
            return NextResponse.json({ error: chapterContentCheck.error }, { status: 400 });
        }
        const safeTitle = titleCheck.value;
        const safeDescription = descriptionCheck.value;
        const safeChapterTitle = chapterTitleCheck.value;
        const safeChapterContent = chapterContentCheck.value;

        if (genre !== undefined) {
            const genreCheck = validateStringField(genre, { field: 'Genre', max: 50 });
            if (!genreCheck.ok) {
                return NextResponse.json({ error: genreCheck.error }, { status: 400 });
            }
        }

        let sanitizedTags: string[] | undefined;
        if (tags !== undefined) {
            const tagsCheck = validateStringArray(tags, { field: 'Tags', maxItems: 20, itemMaxLen: 30 });
            if (!tagsCheck.ok) {
                return NextResponse.json({ error: tagsCheck.error }, { status: 400 });
            }
            sanitizedTags = tagsCheck.value;
        }

        // Create story
        // Generate base slug
        const { slugify } = await import('@/lib/utils/slugify');
        let slug = slugify(safeTitle);

        // Ensure uniqueness
        let counter = 1;
        while (await Story.findOne({ slug })) {
            slug = `${slugify(safeTitle)}-${counter}`;
            counter++;
        }

        const story = await Story.create({
            title: safeTitle,
            slug,
            description: safeDescription,
            author: user._id,
            genre: genre || 'General',
            coverImage,
            status: 'published', // Set to published immediately as it has content
            tags: sanitizedTags ?? (Array.isArray(tags) ? tags : []),
            stats: {
                totalChapters: 1,
                totalBranches: 1,
                totalReads: 0,
                totalLikes: 0
            }
        });

        // Create first chapter
        try {
            const Chapter = (await import('@/lib/models/Chapter')).default;

            const { slugify } = await import('@/lib/utils/slugify');
            const chapterSlug = `${story.slug}-${slugify(safeChapterTitle)}`;

            await Chapter.create({
                story: story._id,
                author: user._id,
                title: safeChapterTitle,
                slug: chapterSlug,
                content: safeChapterContent,
                chapterNumber: '1',
                baseChapterNumber: 1,
                branchId: '1',
                branchType: 'canonical',
                branchOwner: user._id,
                parentChapter: null,
            });

            const populatedStory = await Story.findById(story._id)
                .populate('author', 'username displayName avatar')
                .lean();

            return NextResponse.json(
                { story: populatedStory },
                { status: 201 }
            );

        } catch (chapterError) {
            // Manual Rollback: Delete the story if chapter creation fails
            console.error('Failed to create initial chapter, rolling back story:', chapterError);
            await Story.findByIdAndDelete(story._id);
            throw new Error('Failed to create initial chapter');
        }

    } catch (error: any) {
        console.error('Create story error:', error);
        return handleApiError(error, 'Failed to create story');
    }
}

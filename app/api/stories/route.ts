import { parseStoryCursor } from '@/lib/api/cursor';
import { readJsonObject } from '@/lib/api/read-json';
// File: app/api/stories/route.ts
// Purpose: GET lists published stories (search, genre, author, following, sort, cursor pagination) with the viewer's like/bookmark flags; POST creates a story with its first chapter.
// Working: When `author` is the signed-in user, their drafts and archived stories are included so they can restore them. Everyone else only ever sees published stories.
// Used by: StoryList (home, explore and genre feeds), the profile page and the create page.

import { NextRequest, NextResponse } from 'next/server';
import mongoose, { Types } from 'mongoose';
import connectDB from '@/lib/mongodb';
import Story from '@/lib/models/Story';
import { getAuthUser } from '@/lib/middleware/auth';
import { EngagementService } from '@/lib/services/EngagementService';
import { handleApiError } from '@/lib/api/handle-api-error';
import { buildCaseInsensitiveUsernameRegex } from '@/lib/api/user-lookup';
import { revalidateStory } from '@/lib/cache-tags';
import { normalizeUnicode } from '@/lib/utils/unicode';
import { storyCreateSchema } from '@/lib/api/schemas';
import { rateLimitGuard } from '@/lib/rate-limit';
import { notifyFollowers } from '@/lib/api/notify';
import { getPublicUserVisibilityFilter, sanitizePublicAuthor } from '@/lib/utils/anonymization';

const PUBLIC_STORY_AUTHOR_SELECT = 'username displayName avatar moderation role visibility';

export async function GET(request: NextRequest) {
    try {
        const limited = await rateLimitGuard(
            request,
            { key: 'stories:list', limit: 120, windowMs: 60_000 },
            'Too many requests. Please slow down.'
        );
        if (limited) return limited;

        await connectDB();

        const { searchParams } = new URL(request.url);
        const requestedPage = parseInt(searchParams.get('page') || '1', 10);
        const requestedLimit = parseInt(searchParams.get('limit') || '20', 10);
        const page = Number.isFinite(requestedPage) ? Math.min(Math.max(requestedPage, 1), 1000) : 1;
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

        // Check authentication for the own-stories view, the following feed and engagement status
        const user = await getAuthUser(request);

        if (author) {
            const normalizedAuthor = author.trim();
            const User = (await import('@/lib/models/User')).default;
            const authorLookups: any[] = [];
            const isSelf = !!user && (
                normalizedAuthor === user._id.toString() ||
                normalizedAuthor.toLowerCase() === String(user.username).toLowerCase()
            );

            if (normalizedAuthor) {
                authorLookups.push({
                    username: { $regex: buildCaseInsensitiveUsernameRegex(normalizedAuthor) }
                });
            }

            if (Types.ObjectId.isValid(normalizedAuthor)) {
                authorLookups.push({ _id: new Types.ObjectId(normalizedAuthor) });
            }

            if (isSelf) {
                // Authors see their own drafts and archived stories (on their
                // profile, where they can restore them). Nobody else does.
                query.author = user._id;
                query.status = { $in: ['published', 'draft', 'archived'] };
            } else if (authorLookups.length === 0) {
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

        // Special handling for "following" sort/filter. Applied before search,
        // so the regex fallback below copies it too.
        const sort = searchParams.get('sort');
        if (sort === 'following') {
            // Replaces any author filter, so it must not inherit the own-drafts view.
            query.status = 'published';
            if (user) {
                const Follow = (await import('@/lib/models/Follow')).default;
                const followingDocs = await Follow.find({ follower: user._id }).select('following').lean();
                // Muting someone you follow hides them here too, as on X.
                const muted = new Set((user.mutedAuthors || []).map(String));
                const followingIds = followingDocs
                    .map((doc: any) => doc.following)
                    .filter((id: any) => !muted.has(String(id)));
                if (followingIds.length > 0) {
                    query.author = { $in: followingIds };
                } else {
                    query._id = { $exists: false };
                }
            } else {
                query._id = { $exists: false };
            }
        }

        let fallbackRegexQuery: any = null;
        let usedTextSearch = false;
        if (search) {
            // Capped: this becomes an unanchored regex over every published story.
            const normalizedSearch = search.trim().slice(0, 100);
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

        const cursorData = parseStoryCursor(cursor, sortFields.map(({ field }) => field));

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
                const cursorValue = normalizeCursorValue(field, cursorData.values[field as keyof typeof cursorData.values]);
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
                .select('title slug description genre tags stats createdAt author status')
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
                    .select('title slug description genre tags stats createdAt author status')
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

        // Like/bookmark flags for the whole page in one query, so cards never
        // call /api/likes/check one by one. (Cached pages get the same batch
        // from /api/engagement/flags.)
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

        const headers = { 'Cache-Control': 'private, no-store', Vary: 'Cookie' };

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
        return handleApiError(error, 'Failed to fetch stories');
    }
}

export async function POST(request: NextRequest) {
    try {
        const limited = await rateLimitGuard(
            request,
            { key: 'stories:create', limit: 10, windowMs: 60_000 },
            'Too many story submissions. Please slow down.'
        );
        if (limited) return limited;

        await connectDB();

        const user = await getAuthUser(request);
        if (!user) {
            return NextResponse.json(
                { error: 'Authentication required' },
                { status: 401 }
            );
        }

        const body = await readJsonObject(request);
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
        const baseStorySlug = slugify(title, 'story');
        const baseChapterSlug = slugify(chapterTitle, 'chapter-1');
        const Chapter = (await import('@/lib/models/Chapter')).default;

        const MAX_SLUG_ATTEMPTS = 10;
        let createdStoryId: mongoose.Types.ObjectId | null = null;

        for (let attempt = 0; attempt < MAX_SLUG_ATTEMPTS; attempt += 1) {
            // A numbered suffix ran out after ten stories with the same title
            // ("untitled" for every non-Latin title); a random one does not.
            const storySlug = attempt === 0
                ? baseStorySlug
                : `${baseStorySlug}-${crypto.randomUUID().slice(0, 6)}`;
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

        await notifyFollowers(user, {
            type: 'new_story',
            message: `published a new story, "${title}".`,
            metadata: { storyId: createdStoryId },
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

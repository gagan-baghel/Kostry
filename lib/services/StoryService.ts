// Story listing and creation, used by GET/POST /api/stories.
// The route handles HTTP (rate limit, auth, body validation); this module owns the queries.

import mongoose, { isValidObjectId, Types, type QueryFilter } from 'mongoose';
import Story, { type IStory } from '@/lib/models/Story';
import Chapter from '@/lib/models/Chapter';
import User from '@/lib/models/User';
import Like from '@/lib/models/Like';
import Bookmark from '@/lib/models/Bookmark';
import Comment from '@/lib/models/Comment';
import CommentVote from '@/lib/models/CommentVote';
import MergeRequest from '@/lib/models/MergeRequest';
import type { AuthUser } from '@/lib/middleware/auth';
import { EngagementService } from '@/lib/services/EngagementService';
import { getFollowedIds } from '@/lib/services/UserQueryService';
import { encodeStoryCursor, parseStoryCursor, type SortField } from '@/lib/api/cursor';
import { buildCaseInsensitiveUsernameRegex } from '@/lib/api/user-lookup';
import { getPublicUserVisibilityFilter, PUBLIC_AUTHOR_SELECT, sanitizePublicAuthor } from '@/lib/utils/anonymization';
import { slugify } from '@/lib/utils/slugify';
import { sameId } from '@/lib/utils/ids';
import { escapeRegExp } from '@/lib/api/validation';
import { HttpError, runInTransaction } from '@/lib/api/transaction';

type StoryFilter = QueryFilter<IStory>;
type SortOrder = Record<string, 1 | -1>;

export type StorySort = 'popular' | 'new' | 'trending' | 'following' | null;

export interface ListStoriesParams {
    page: number;
    limit: number;
    cursor: string | null;
    genre: string | null;
    author: string | null;
    search: string | null;
    sort: StorySort | string | null;
}

const LIST_SELECT = 'title slug description genre tags stats createdAt author status';
const SEARCH_MAX_LENGTH = 100;
const TEXT_SEARCH_MIN_LENGTH = 2;
const MAX_SLUG_ATTEMPTS = 10;
const MATCH_NOTHING = { $exists: false } as const;

const SORT_ORDERS: Record<string, SortOrder> = {
    popular: { 'stats.totalLikes': -1, createdAt: -1, _id: -1 },
    trending: { 'stats.totalLikes': -1, 'stats.totalReads': -1, createdAt: -1, _id: -1 },
};
const DEFAULT_SORT: SortOrder = { createdAt: -1, _id: -1 };

function isSelf(viewer: AuthUser | null, author: string): viewer is AuthUser {
    return (
        !!viewer && (author === viewer._id.toString() || author.toLowerCase() === String(viewer.username).toLowerCase())
    );
}

/** Narrows `query` to one author. The author's own view includes their drafts and archived stories. */
async function applyAuthorFilter(query: StoryFilter, author: string, viewer: AuthUser | null) {
    const normalized = author.trim();
    if (isSelf(viewer, normalized)) {
        query.author = viewer._id;
        query.status = { $in: ['published', 'draft', 'archived'] };
        return;
    }

    const lookups: QueryFilter<Record<string, unknown>>[] = [];
    if (normalized) lookups.push({ username: { $regex: buildCaseInsensitiveUsernameRegex(normalized) } });
    if (Types.ObjectId.isValid(normalized)) lookups.push({ _id: new Types.ObjectId(normalized) });
    if (lookups.length === 0) {
        query._id = MATCH_NOTHING;
        return;
    }

    const authorUser = await User.findOne({ ...getPublicUserVisibilityFilter(), $or: lookups })
        .select('_id')
        .lean();
    if (authorUser?._id) query.author = authorUser._id;
    else query._id = MATCH_NOTHING;
}

/** Restricts `query` to authors the viewer follows (minus muted ones). Replaces any author filter. */
async function applyFollowingFilter(query: StoryFilter, viewer: AuthUser | null) {
    query.status = 'published';
    if (!viewer) {
        query._id = MATCH_NOTHING;
        return;
    }
    // Muting someone you follow hides them here too, as on X.
    const muted = new Set((viewer.mutedAuthors || []).map(String));
    const followingIds = (await getFollowedIds(viewer._id)).filter((id) => !muted.has(String(id)));
    if (followingIds.length > 0) query.author = { $in: followingIds };
    else query._id = MATCH_NOTHING;
}

/** Adds the search clause. Returns a regex-only fallback filter when the text index is used. */
function applySearch(query: StoryFilter, search: string): StoryFilter | null {
    const normalized = search.trim().slice(0, SEARCH_MAX_LENGTH);
    const regex = new RegExp(escapeRegExp(normalized), 'i');
    const regexClause = [{ title: { $regex: regex } }, { description: { $regex: regex } }];

    if (normalized.length < TEXT_SEARCH_MIN_LENGTH) {
        query.$or = regexClause;
        return null;
    }
    const fallback: StoryFilter = { ...query, $or: regexClause };
    query.$text = { $search: normalized };
    return fallback;
}

function buildCursorFilter(cursor: ReturnType<typeof parseStoryCursor>, sortFields: SortField[]): StoryFilter | null {
    if (!cursor) return null;
    const values = cursor.values as Record<string, unknown>;
    const or: Record<string, unknown>[] = [];
    let prefix: Record<string, unknown> = {};
    for (const { field, dir } of sortFields) {
        if (!(field in values)) return null;
        const raw = values[field];
        const value =
            field === 'createdAt' && typeof raw === 'string'
                ? new Date(raw)
                : field === '_id' && typeof raw === 'string'
                  ? new Types.ObjectId(raw)
                  : raw;
        or.push({ ...prefix, [field]: { [dir === -1 ? '$lt' : '$gt']: value } });
        prefix = { ...prefix, [field]: value };
    }
    return { $or: or } as StoryFilter;
}

export async function listStories(params: ListStoriesParams, viewer: AuthUser | null) {
    const query: StoryFilter = { status: 'published' };
    if (params.genre) query.genre = params.genre;
    if (params.author) await applyAuthorFilter(query, params.author, viewer);
    // Applied before search, so the regex fallback copies it too.
    if (params.sort === 'following') await applyFollowingFilter(query, viewer);
    const fallbackQuery = params.search ? applySearch(query, params.search) : null;

    // hasOwn, not a plain lookup: `?sort=constructor` must not reach Object.prototype.
    const sortOrder = params.sort && Object.hasOwn(SORT_ORDERS, params.sort) ? SORT_ORDERS[params.sort] : DEFAULT_SORT;
    const sortFields: SortField[] = Object.entries(sortOrder).map(([field, dir]) => ({ field, dir }));
    const cursor = parseStoryCursor(
        params.cursor,
        sortFields.map(({ field }) => field),
    );
    const cursorFilter = buildCursorFilter(cursor, sortFields);
    const skip = cursor ? 0 : (params.page - 1) * params.limit;

    // $and so the cursor never clobbers an existing $or (search fallback).
    const run = (base: StoryFilter) =>
        Promise.all([
            Story.find(cursorFilter ? { $and: [base, cursorFilter] } : base)
                .select(LIST_SELECT)
                .populate('author', PUBLIC_AUTHOR_SELECT)
                .sort(sortOrder)
                .skip(skip)
                .limit(params.limit)
                .lean(),
            Story.countDocuments(base),
        ]);

    let [stories, total] = await run(query);
    // Fall back on the text index finding nothing at all (total, not this page),
    // so every page of one search uses the same matching mode.
    if (total === 0 && fallbackQuery) {
        [stories, total] = await run(fallbackQuery);
    }

    const items = await EngagementService.withFlags(
        viewer?._id.toString(),
        'story',
        stories.map((story) => ({ ...story, author: sanitizePublicAuthor(story.author) })),
    );

    const last = items.length === params.limit ? items[items.length - 1] : null;
    return {
        stories: items,
        pagination: {
            page: params.page,
            limit: params.limit,
            total,
            totalPages: Math.ceil(total / params.limit),
            nextCursor: last ? encodeStoryCursor(last, sortFields) : null,
        },
    };
}

export interface CreateStoryInput {
    title: string;
    description: string;
    chapterTitle: string;
    chapterContent: string;
    genre?: string;
    coverImage?: string;
    tags?: string[];
}

function isSlugCollision(error: unknown) {
    const code = (error as { code?: number | string } | null)?.code;
    return code === 'SLUG_EXISTS' || code === 11000;
}

/** Creates a published story with its first canonical chapter in one transaction. Returns the new story id. */
export async function createStory(input: CreateStoryInput, author: AuthUser): Promise<Types.ObjectId> {
    const baseStorySlug = slugify(input.title, 'story');
    const baseChapterSlug = slugify(input.chapterTitle, 'chapter-1');

    for (let attempt = 0; attempt < MAX_SLUG_ATTEMPTS; attempt += 1) {
        // A numbered suffix ran out after ten stories with the same title
        // ("untitled" for every non-Latin title); a random one does not.
        const storySlug = attempt === 0 ? baseStorySlug : `${baseStorySlug}-${crypto.randomUUID().slice(0, 6)}`;
        const session = await mongoose.startSession();
        try {
            return await session.withTransaction(async () => {
                const existing = await Story.findOne({ slug: storySlug }).select('_id').session(session).lean();
                if (existing) throw Object.assign(new Error('Story slug already exists'), { code: 'SLUG_EXISTS' });

                const [story] = await Story.create(
                    [
                        {
                            title: input.title,
                            slug: storySlug,
                            description: input.description,
                            author: author._id,
                            genre: input.genre || 'General',
                            coverImage: input.coverImage,
                            status: 'published',
                            tags: input.tags ?? [],
                            stats: { totalChapters: 1, totalBranches: 1, totalReads: 0, totalLikes: 0 },
                        },
                    ],
                    { session },
                );

                await Chapter.create(
                    [
                        {
                            story: story._id,
                            author: author._id,
                            title: input.chapterTitle,
                            slug: `${storySlug}-${baseChapterSlug}`,
                            content: input.chapterContent,
                            chapterNumber: '1',
                            baseChapterNumber: 1,
                            branchId: '1',
                            branchType: 'canonical',
                            branchOwner: author._id,
                            parentChapter: null,
                        },
                    ],
                    { session },
                );

                return story._id as Types.ObjectId;
            });
        } catch (error) {
            if (isSlugCollision(error) && attempt < MAX_SLUG_ATTEMPTS - 1) continue;
            throw error;
        } finally {
            await session.endSession();
        }
    }
    throw new HttpError(409, 'Failed to allocate a unique story slug. Please try again.');
}

export function getStoryWithAuthor(storyId: Types.ObjectId | string) {
    return Story.findById(storyId).populate('author', 'username displayName avatar').lean();
}

const DETAIL_SELECT = 'title slug description genre tags stats createdAt author status';

/**
 * Looks a story up by ObjectId first, then by slug. The author is populated for
 * display unless `populateAuthor` is false (callers that only compare ids).
 */
export async function findStoryByIdOrSlug(idOrSlug: string, select = DETAIL_SELECT, populateAuthor = true) {
    const find = (filter: QueryFilter<IStory>) => {
        const query = Story.findOne(filter).select(select);
        return (populateAuthor ? query.populate('author', PUBLIC_AUTHOR_SELECT) : query).lean();
    };
    if (isValidObjectId(idOrSlug)) {
        const byId = await find({ _id: idOrSlug });
        if (byId) return byId;
    }
    return find({ slug: idOrSlug });
}

/**
 * A story and its root chapter as `viewer` may see them: drafts and archived
 * stories are visible to their author only, and an archived root chapter only
 * to the story or chapter author. Null when the viewer may not see the story.
 */
export async function getStoryForViewer(idOrSlug: string, viewer: AuthUser | null) {
    const story = await findStoryByIdOrSlug(idOrSlug);
    if (!story) return null;
    const isStoryAuthor = !!viewer && sameId(story.author, viewer._id);
    if (story.status !== 'published' && !isStoryAuthor) return null;

    // The root chapter: the unique index guarantees there is one.
    const root = await Chapter.findOne({ story: story._id, parentChapter: null })
        .select('title slug chapterNumber branchType createdAt author isArchived')
        .lean();
    const canSeeRoot = !root?.isArchived || isStoryAuthor || (!!viewer && sameId(root.author, viewer._id));

    return {
        story: { ...story, author: sanitizePublicAuthor(story.author) },
        firstChapter: canSeeRoot ? root : null,
    };
}

/** Loads a story for writing and checks the caller is its author. */
async function requireOwnStory(storyId: string, user: AuthUser, action: string, session?: mongoose.ClientSession) {
    const story = await Story.findById(storyId).session(session ?? null);
    if (!story) throw new HttpError(404, 'Story not found');
    if (!sameId(story.author, user._id)) throw new HttpError(403, `Only the author can ${action} this story`);
    return story;
}

export type StoryUpdate = {
    title?: string;
    description?: string;
    genre?: string;
    coverImage?: string;
    tags?: string[];
    status?: 'draft' | 'published' | 'archived';
};

export async function updateStory(storyId: string, user: AuthUser, update: StoryUpdate) {
    const story = await requireOwnStory(storyId, user, 'update');

    // The slug is deliberately not re-derived from a new title: it is the
    // story's public URL, and changing it would break every shared link.
    if (update.title) story.title = update.title;
    if (update.description) story.description = update.description;
    if (update.genre) story.genre = update.genre;
    if (update.tags) story.tags = update.tags;
    if (update.coverImage !== undefined) story.coverImage = update.coverImage || undefined;
    if (update.status) story.status = update.status;
    await story.save();

    const updated = await Story.findById(story._id).populate('author', PUBLIC_AUTHOR_SELECT).lean();
    return updated ? { ...updated, author: sanitizePublicAuthor(updated.author) } : null;
}

/**
 * Deletes a single-chapter story with everything attached to it. A story that
 * has grown branches belongs to its contributors too, so it is archived instead.
 */
export function deleteOrArchiveStory(storyId: string, user: AuthUser) {
    return runInTransaction(async (session) => {
        const story = await requireOwnStory(storyId, user, 'delete', session);

        const chapterCount = await Chapter.countDocuments({ story: story._id }).session(session);
        if (chapterCount > 1) {
            story.status = 'archived';
            await story.save({ session });
            return {
                slug: story.slug,
                body: { message: 'Story archived (cannot delete stories with branches)', story },
            };
        }

        const chapterIds = (await Chapter.find({ story: story._id }).select('_id').session(session).lean()).map(
            (chapter) => chapter._id,
        );
        const commentFilter = {
            $or: [
                { targetType: 'story' as const, targetId: story._id },
                { targetType: 'chapter' as const, targetId: { $in: chapterIds } },
            ],
        };
        const engagementFilter = {
            $or: [
                { targetType: 'story' as const, target: story._id },
                { targetType: 'chapter' as const, target: { $in: chapterIds } },
            ],
        };
        const commentIds = (await Comment.find(commentFilter).select('_id').session(session).lean()).map(
            (comment) => comment._id,
        );
        if (commentIds.length > 0) {
            await CommentVote.deleteMany({ comment: { $in: commentIds } }).session(session);
        }
        await Comment.deleteMany(commentFilter).session(session);
        await Like.deleteMany(engagementFilter).session(session);
        await Bookmark.deleteMany(engagementFilter).session(session);
        await MergeRequest.deleteMany({ story: story._id }).session(session);
        await Chapter.deleteMany({ story: story._id }).session(session);
        await Story.deleteOne({ _id: story._id }).session(session);

        return { slug: story.slug, body: { message: 'Story deleted successfully' } };
    });
}

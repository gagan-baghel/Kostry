// Chapter reads and edits behind /api/chapters/[id], /api/chapters/recent and the branch map.
// Creating chapters lives in ChapterCreationService; delete/archive/promote in ChapterLifecycleService.
// Routes handle HTTP (rate limit, auth, body parsing); this module owns the queries.

import mongoose, { isValidObjectId, type QueryFilter, type Types } from 'mongoose';
import Chapter, { type IChapter } from '@/lib/models/Chapter';
import Story from '@/lib/models/Story';
import type { AuthUser } from '@/lib/middleware/auth';
import { HttpError } from '@/lib/api/transaction';
import { resolveChapterFilter } from '@/lib/api/chapter-lookup';
import { encodeDateCursor, parseDateCursor } from '@/lib/api/cursor';
import { EngagementService } from '@/lib/services/EngagementService';
import { getFollowedIds } from '@/lib/services/UserQueryService';
import { findStoryByIdOrSlug } from '@/lib/services/StoryService';
import { canViewArchivedChapter, hasArchivedAncestor } from '@/lib/utils/archive';
import { normalizeTitle } from '@/lib/utils/normalize-title';
import { refId, sameId } from '@/lib/utils/ids';
import { PUBLIC_AUTHOR_SELECT, sanitizePublicAuthor } from '@/lib/utils/anonymization';

type ChapterFilter = QueryFilter<IChapter>;

const UNIVERSE_SELECT =
    'chapterNumber baseChapterNumber title slug branchType author parentChapter createdAt isArchived anonymization';
const TREE_ORDER = { baseChapterNumber: 1, chapterNumber: 1, createdAt: 1 } as const;

/**
 * Every chapter of a story the viewer may see on the branch map, with counts.
 * Pending branches are shown to the story author only; archived chapters only
 * to their own author (and archived canonical ones to the story author).
 * Null when the story does not exist or the viewer may not see it.
 */
export async function getStoryUniverse(idOrSlug: string, viewer: AuthUser | null) {
    const story = await findStoryByIdOrSlug(idOrSlug, '_id author status', false);
    if (!story) return null;

    const isStoryAuthor = !!viewer && sameId(story.author, viewer._id);
    if (story.status !== 'published' && !isStoryAuthor) return null;

    const visible: ChapterFilter = {
        story: story._id,
        isArchived: { $ne: true },
        branchType: { $in: isStoryAuthor ? ['canonical', 'fanfiction', 'pending'] : ['canonical', 'fanfiction'] },
    };
    const queries = [visible];
    if (viewer) {
        queries.push({
            story: story._id,
            isArchived: true,
            $or: [
                { branchType: { $in: ['canonical', 'fanfiction'] }, author: viewer._id },
                ...(isStoryAuthor ? [{ branchType: 'canonical' as const }] : []),
            ],
        });
    }

    const [visibleChapters, archivedChapters = []] = await Promise.all(
        queries.map((filter) =>
            Chapter.find(filter)
                .select(UNIVERSE_SELECT)
                .populate('author', PUBLIC_AUTHOR_SELECT)
                .sort(TREE_ORDER)
                .lean(),
        ),
    );
    const seen = new Set(visibleChapters.map((chapter) => chapter._id.toString()));
    const chapters = [
        ...visibleChapters,
        ...archivedChapters.filter((chapter) => !seen.has(chapter._id.toString())),
    ].map((chapter) => ({ ...chapter, author: sanitizePublicAuthor(chapter.author, chapter.anonymization) }));

    const live = chapters.filter((chapter) => !chapter.isArchived);
    const groupedByType = {
        canonical: live.filter((chapter) => chapter.branchType === 'canonical'),
        fanfiction: live.filter((chapter) => chapter.branchType === 'fanfiction'),
        pending: live.filter((chapter) => chapter.branchType === 'pending'),
    };
    return {
        chapters,
        groupedByType,
        stats: {
            total: live.length,
            canonical: groupedByType.canonical.length,
            fanfiction: groupedByType.fanfiction.length,
            pending: groupedByType.pending.length,
        },
    };
}

// ---------------------------------------------------------------------------
// Reading and editing one chapter (GET/PUT /api/chapters/[id])
// ---------------------------------------------------------------------------

const idString = (ref: unknown) => {
    const id = refId(ref);
    return id == null ? null : String(id);
};

/** Resolves the optional `?story=` scope (id or slug) to a story id. */
async function resolveStoryScope(storyParam: string | null): Promise<string | null> {
    if (!storyParam) return null;
    if (isValidObjectId(storyParam)) return storyParam;
    const story = await Story.findOne({ slug: storyParam }).select('_id').lean();
    if (!story) throw new HttpError(404, 'Story not found');
    return story._id.toString();
}

/**
 * One chapter with its visible continuations, as `viewer` may see it: hidden
 * stories, pending submissions and archived paths are visible only to the
 * people involved. Throws a 404 `HttpError` otherwise.
 */
export async function getChapterForViewer(idOrSlug: string, storyParam: string | null, viewer: AuthUser | null) {
    const filter = await resolveChapterFilter(idOrSlug, { storyId: await resolveStoryScope(storyParam) });
    const raw = await Chapter.findOne(filter)
        .select(
            'story author branchOwner parentChapter title slug content chapterNumber baseChapterNumber branchType stats createdAt isArchived anonymization',
        )
        .populate('author', PUBLIC_AUTHOR_SELECT)
        .populate('branchOwner', PUBLIC_AUTHOR_SELECT)
        .populate('parentChapter', 'title slug _id chapterNumber')
        .populate<{
            story: { _id: Types.ObjectId; title: string; slug: string; status: string; author: unknown } | null;
        }>({
            path: 'story',
            select: 'title slug author status',
            populate: { path: 'author', select: `_id ${PUBLIC_AUTHOR_SELECT}` },
        })
        .lean();

    const notFound = new HttpError(404, 'Chapter not found');
    if (!raw) throw notFound;
    if (!raw.isArchived && (await hasArchivedAncestor(raw._id))) throw notFound;

    const viewerId = viewer ? viewer._id.toString() : null;
    const chapterAuthorId = idString(raw.author) || '';
    const storyAuthorId = idString(raw.story?.author);
    const isInvolved = !!viewerId && (viewerId === chapterAuthorId || viewerId === storyAuthorId);

    if (raw.story?.status !== 'published' && !isInvolved) throw notFound;
    if (
        raw.isArchived &&
        !canViewArchivedChapter({ chapterAuthorId, storyAuthorId, branchType: raw.branchType, viewerId })
    ) {
        throw notFound;
    }
    if (raw.branchType === 'pending' && !isInvolved) throw notFound;

    const children = await Chapter.find({ parentChapter: raw._id, branchType: { $in: ['canonical', 'fanfiction'] } })
        .select('title slug chapterNumber branchType author createdAt isArchived anonymization')
        .populate('author', PUBLIC_AUTHOR_SELECT)
        .sort({ branchType: 1, branchId: 1 })
        .lean();

    const chapter = {
        ...raw,
        author: sanitizePublicAuthor(raw.author, raw.anonymization),
        branchOwner: sanitizePublicAuthor(raw.branchOwner),
        story: raw.story ? { ...raw.story, author: sanitizePublicAuthor(raw.story.author) } : raw.story,
        hasChildren: children.length > 0,
    };
    const visibleChildren = children
        .filter(
            (child) =>
                !child.isArchived ||
                canViewArchivedChapter({
                    chapterAuthorId: idString(child.author) || '',
                    storyAuthorId,
                    branchType: child.branchType,
                    viewerId,
                }),
        )
        .map((child) => ({ ...child, author: sanitizePublicAuthor(child.author, child.anonymization) }));

    return { chapter, children: visibleChildren };
}

/**
 * Edits a chapter's title and text. Only the chapter's own author may, whoever
 * owns the story. The slug is kept even when the title changes, as with
 * stories: it is the public URL, and changing it would break shared links.
 */
export async function updateChapter(chapterId: string, user: AuthUser, update: { title: string; content: string }) {
    // An invalid id throws a CastError here, which handleApiError maps to 400.
    const chapter = await Chapter.findById(chapterId);
    if (!chapter) throw new HttpError(404, 'Chapter not found');
    if (!sameId(chapter.author, user._id)) throw new HttpError(403, 'Only the author can edit this chapter');

    // Same rule as creation: sibling chapters need distinct titles.
    const titleNormalized = normalizeTitle(update.title);
    if (titleNormalized !== chapter.titleNormalized) {
        const clash = await Chapter.exists({
            _id: { $ne: chapter._id },
            story: chapter.story,
            parentChapter: chapter.parentChapter,
            titleNormalized,
        });
        if (clash) throw new HttpError(409, 'A chapter with this title already exists under the same parent');
    }

    chapter.title = update.title;
    chapter.titleNormalized = titleNormalized;
    chapter.content = update.content;
    await chapter.save();

    const story = await Story.findById(chapter.story).select('slug').lean();
    return { chapter, storySlug: story?.slug };
}

// ---------------------------------------------------------------------------
// Recent chapters (GET /api/chapters/recent) and title checks
// ---------------------------------------------------------------------------

type CardChapter = {
    _id: Types.ObjectId;
    title: string;
    slug: string;
    chapterNumber: string;
    createdAt: Date;
    author: unknown;
    anonymization?: IChapter['anonymization'];
    stats?: Partial<IChapter['stats']>;
    story: { title?: string; slug?: string } | null;
};

/** A chapter shaped like a story card, as feeds and the bookmarks page render it. */
export function toChapterCard(chapter: CardChapter) {
    const storyTitle = chapter.story?.title || 'Unknown Story';
    const storySlug = chapter.story?.slug;
    return {
        _id: chapter._id,
        title: chapter.title,
        slug: `${storySlug}/chapters/${chapter.slug}`,
        description: `Chapter ${chapter.chapterNumber} of ${storyTitle}.`,
        genre: 'Chapter',
        author: sanitizePublicAuthor(chapter.author, chapter.anonymization),
        stats: {
            totalLikes: chapter.stats?.likes || 0,
            totalReads: chapter.stats?.reads || 0,
            totalBranches: chapter.stats?.continuations || 0,
            totalChapters: 0,
        },
        createdAt: chapter.createdAt,
        type: 'chapter' as const,
        parentStoryTitle: storyTitle,
        parentStorySlug: storySlug,
    };
}

// ---------------------------------------------------------------------------
// ---------------------------------------------------------------------------

export interface RecentChaptersParams {
    limit: number;
    cursor: string | null;
    followingOnly: boolean;
}

/** Site-wide recent chapters, newest first, optionally only from accounts the viewer follows. */
export async function listRecentChapters(params: RecentChaptersParams, viewer: AuthUser | null) {
    const empty = { chapters: [], pagination: { nextCursor: null } };
    const query: ChapterFilter = { branchType: { $in: ['canonical', 'fanfiction'] }, isArchived: { $ne: true } };

    if (params.followingOnly) {
        if (!viewer) return empty;
        const followingIds = await getFollowedIds(viewer._id);
        if (followingIds.length === 0) return empty;
        query.author = { $in: followingIds };
    }

    const cursor = parseDateCursor(params.cursor);
    if (cursor) {
        const cursorDate = new Date(cursor.createdAt);
        query.$or = [
            { createdAt: { $lt: cursorDate } },
            { createdAt: cursorDate, _id: { $lt: new mongoose.Types.ObjectId(cursor._id) } },
        ];
    }

    const chapters = await Chapter.find(query)
        .select('title slug chapterNumber stats createdAt author story anonymization')
        .populate('author', PUBLIC_AUTHOR_SELECT)
        .populate<{
            story: { _id: Types.ObjectId; title: string; slug: string; status: string; author: Types.ObjectId } | null;
        }>('story', 'title slug status author')
        .sort({ createdAt: -1, _id: -1 })
        .limit(params.limit)
        .lean();

    const viewerId = viewer?._id;
    const visible = chapters.filter((chapter) => {
        const story = chapter.story;
        if (!story?.slug) return false;
        if (story.status === 'published') return true;
        return !!viewerId && (sameId(story.author, viewerId) || sameId(chapter.author, viewerId));
    });

    const cards = await EngagementService.withFlags(viewerId?.toString(), 'chapter', visible.map(toChapterCard));

    const last = chapters[chapters.length - 1];
    return {
        chapters: cards,
        pagination: { nextCursor: last ? encodeDateCursor(last) : null },
    };
}

/** Throws 409 when a sibling under `parentChapterId` (or the root) already has this title. */
export async function assertTitleAvailable(storyId: string, parentChapterId: string | null, title: string) {
    if (parentChapterId) {
        const parent = await Chapter.findById(parentChapterId).select('isArchived').lean();
        if (parent?.isArchived) throw new HttpError(409, 'Parent chapter is archived');
    }
    const existing = await Chapter.exists({
        story: storyId,
        parentChapter: parentChapterId,
        // The same key creation checks (and the unique index enforces).
        titleNormalized: normalizeTitle(title),
    });
    if (existing) throw new HttpError(409, 'A chapter with this title already exists under the same parent');
}

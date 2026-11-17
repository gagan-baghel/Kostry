// Chapter reads and writes behind the /api/chapters and /api/stories/[id]/universe routes.
// Routes handle HTTP (rate limit, auth, body parsing); this module owns the queries.

import mongoose, { isValidObjectId, type QueryFilter, type Types } from 'mongoose';
import Chapter, { type IChapter } from '@/lib/models/Chapter';
import Story, { type IStory } from '@/lib/models/Story';
import MergeRequest from '@/lib/models/MergeRequest';
import User from '@/lib/models/User';
import type { AuthUser } from '@/lib/middleware/auth';
import { HttpError, runInTransaction } from '@/lib/api/transaction';
import { notifyBestEffort, notifyFollowers } from '@/lib/api/notify';
import { canViewArchivedChapter, hasArchivedAncestor } from '@/lib/utils/archive';
import { resolveChapterFilter } from '@/lib/api/chapter-lookup';
import { encodeDateCursor, parseDateCursor } from '@/lib/api/cursor';
import { EngagementService } from '@/lib/services/EngagementService';
import { getFollowedIds } from '@/lib/services/UserQueryService';
import { buildUniqueSlug } from '@/lib/utils/build-unique-slug';
import { slugify } from '@/lib/utils/slugify';
import { normalizeTitle } from '@/lib/utils/normalize-title';
import { isUserAccessBlocked } from '@/lib/utils/anonymization';
import {
    type BranchInfo,
    childBaseNumber,
    getNextCanonicalBranch,
    getNextFanfictionBranch,
    promoteLineageToCanonical,
    promotionNotifications,
} from '@/lib/utils/branching';
import { findStoryByIdOrSlug } from '@/lib/services/StoryService';
import { refId, sameId } from '@/lib/utils/ids';
import { PUBLIC_AUTHOR_SELECT, sanitizePublicAuthor } from '@/lib/utils/anonymization';

type ChapterFilter = QueryFilter<IChapter>;

const UNIVERSE_SELECT = 'chapterNumber baseChapterNumber title slug branchType author parentChapter createdAt isArchived anonymization';
const TREE_ORDER = { baseChapterNumber: 1, chapterNumber: 1, createdAt: 1 } as const;

/**
 * Every chapter of a story the viewer may see on the branch map, with counts.
 * Pending branches are shown to the story author only; archived chapters only
 * to their own author (and archived canonical ones to the story author).
 * Null when the story does not exist or the viewer may not see it.
 */
export async function getStoryUniverse(idOrSlug: string, viewer: AuthUser | null) {
    const story = await findStoryByIdOrSlug(idOrSlug, '_id author status');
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

    const [visibleChapters, archivedChapters = []] = await Promise.all(queries.map((filter) =>
        Chapter.find(filter).select(UNIVERSE_SELECT).populate('author', PUBLIC_AUTHOR_SELECT).sort(TREE_ORDER).lean()
    ));
    const seen = new Set(visibleChapters.map((chapter) => chapter._id.toString()));
    const chapters = [...visibleChapters, ...archivedChapters.filter((chapter) => !seen.has(chapter._id.toString()))]
        .map((chapter) => ({ ...chapter, author: sanitizePublicAuthor(chapter.author, chapter.anonymization) }));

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
// Creating a chapter (POST /api/chapters)
// ---------------------------------------------------------------------------

export interface CreateChapterInput {
    storyId: string;
    parentChapterId: string;
    title: string;
    content: string;
    submitForMerge?: boolean;
    branchType?: 'canonical' | 'fanfiction';
}

export interface CreatedChapter {
    chapterId: Types.ObjectId;
    story: { _id: Types.ObjectId; slug: string };
    extra: Record<string, unknown>;
}

async function ensureUniqueTitleUnderParent(storyId: string, parentChapterId: string, title: string, session: mongoose.ClientSession) {
    const existing = await Chapter.findOne(
        { story: storyId, parentChapter: parentChapterId, titleNormalized: normalizeTitle(title) },
        undefined,
        { session }
    ).lean();
    if (existing) {
        // 409, not 400: the request is well-formed, it lost a race for a name.
        throw new HttpError(409, 'A chapter with this title already exists under the same parent');
    }
}

/**
 * Re-read the parent inside the transaction and refuse anything that cannot be
 * continued. The pre-transaction checks give fast, friendly errors; these are
 * the ones that hold under concurrency.
 */
async function loadContinuableParent(parentChapterId: string, session: mongoose.ClientSession) {
    const parent = await Chapter.findById(parentChapterId).session(session);
    if (!parent) throw new HttpError(404, 'Parent chapter not found');
    if (parent.isArchived || await hasArchivedAncestor(parent._id, session)) {
        throw new HttpError(409, 'Parent chapter is archived');
    }
    return parent;
}

/** Inserts a published child chapter and bumps the parent/story counters. */
async function insertPublishedChild(params: {
    session: mongoose.ClientSession;
    storyId: string;
    parentId: Types.ObjectId;
    author: Types.ObjectId;
    branchOwner: Types.ObjectId;
    branchType: 'canonical' | 'fanfiction';
    branchInfo: BranchInfo;
    slugPrefix: string;
    title: string;
    content: string;
}) {
    const { session } = params;
    const slug = await buildUniqueSlug({ storyId: params.storyId, baseSlug: `${params.slugPrefix}-${slugify(params.title)}`, session });
    const [created] = await Chapter.create([{
        story: params.storyId,
        author: params.author,
        title: params.title,
        slug,
        content: params.content,
        ...params.branchInfo,
        parentChapter: params.parentId,
        branchType: params.branchType,
        branchOwner: params.branchOwner,
    }], { session });

    await Chapter.findByIdAndUpdate(params.parentId, { $inc: { 'stats.continuations': 1 }, $set: { isLocked: true } }, { session });
    await Story.findByIdAndUpdate(params.storyId, { $inc: { 'stats.totalChapters': 1, 'stats.totalBranches': 1 } }, { session });
    return created._id as Types.ObjectId;
}

/** Fast pre-transaction checks with friendly errors. */
async function loadCreationTargets(input: CreateChapterInput, user: AuthUser) {
    const story = await Story.findById(input.storyId);
    if (!story) throw new HttpError(404, 'Story not found');

    const isStoryAuthor = sameId(story.author, user._id);
    if (story.status === 'archived') {
        throw new HttpError(409, 'This story is archived and no longer accepts new chapters');
    }
    if (story.status !== 'published' && !isStoryAuthor) throw new HttpError(404, 'Story not found');

    const parent = await Chapter.findById(input.parentChapterId);
    // A parent from a different story would graft this chapter onto another
    // story's tree. Treat it as not found rather than trusting the body.
    if (!parent || !sameId(parent.story, story._id)) throw new HttpError(404, 'Parent chapter not found');
    if (parent.branchType === 'pending') {
        throw new HttpError(409, 'That chapter is still waiting for review and cannot be continued yet');
    }
    if (parent.isArchived || await hasArchivedAncestor(parent._id)) {
        throw new HttpError(409, 'Cannot create a chapter under an archived path');
    }
    return { story, parent, isStoryAuthor };
}

type StoryDoc = mongoose.HydratedDocument<IStory>;
type ParentChapter = mongoose.HydratedDocument<IChapter>;

/** Story author: straight into canon. Extending a fan-fiction path adopts that path into canon first. */
async function createCanonicalChapter(input: CreateChapterInput, user: AuthUser, story: StoryDoc, parent: ParentChapter) {
    const { chapterId, promoted } = await runInTransaction(async (session) => {
        await loadContinuableParent(input.parentChapterId, session);
        await ensureUniqueTitleUnderParent(input.storyId, input.parentChapterId, input.title, session);
        const promoted = await promoteLineageToCanonical(parent._id, user._id, session);
        const chapterId = await insertPublishedChild({
            session,
            storyId: input.storyId,
            parentId: parent._id,
            author: user._id,
            branchOwner: story.author,
            branchType: 'canonical',
            branchInfo: await getNextCanonicalBranch(parent._id, session),
            slugPrefix: story.slug || 'story',
            title: input.title,
            content: input.content,
        });
        return { chapterId, promoted };
    });

    await notifyBestEffort(
        promotionNotifications(promoted, { storyId: input.storyId, storyTitle: story.title, promotedBy: user._id }),
        'chapter create: adopted into canon'
    );
    await notifyFollowers(user, {
        type: 'new_chapter',
        message: `added "${input.title}" to "${story.title}".`,
        metadata: { storyId: story._id, chapterId },
    });
    return { chapterId, extra: { message: 'Chapter added to canonical story' } };
}

/** Contributor pitch: a pending chapter plus a merge request for the parent's owner to review. */
async function createPitch(input: CreateChapterInput, user: AuthUser, story: StoryDoc, parent: ParentChapter) {
    // Fan-fiction paths are their own timelines; only the story author can
    // bring one into canon (by extending or promoting it).
    if (parent.branchType === 'fanfiction') {
        throw new HttpError(400, 'Chapters that continue an alternate path cannot be submitted to the main story. Publish it as an alternate instead.');
    }
    // Pitches are reviewed by the story author. A deleted or banned author can
    // never decide one, so it would wait forever.
    const storyAuthor = await User.findById(story.author).select('moderation').lean();
    if (isUserAccessBlocked(storyAuthor)) {
        throw new HttpError(409, 'This story’s author is no longer active, so pitches can’t be reviewed. Publish it as an alternate branch instead.');
    }
    const existingRequest = await MergeRequest.exists({
        story: input.storyId,
        targetParent: input.parentChapterId,
        submitter: user._id,
        status: 'pending',
    });
    if (existingRequest) {
        throw new HttpError(409, 'You already have a pending submission for this chapter. Please wait for review.');
    }

    const { chapterId, mergeRequest } = await runInTransaction(async (session) => {
        const fresh = await loadContinuableParent(input.parentChapterId, session);
        await ensureUniqueTitleUnderParent(input.storyId, input.parentChapterId, input.title, session);
        const slug = await buildUniqueSlug({ storyId: input.storyId, baseSlug: `${slugify(input.title)}-pending`, session });
        const baseChapterNumber = childBaseNumber(fresh);

        // Placeholder numbers: the real ones are claimed when the author
        // accepts (canonical) or rejects (fan-fiction) the submission.
        const [created] = await Chapter.create([{
            story: input.storyId,
            author: user._id,
            title: input.title,
            slug,
            content: input.content,
            chapterNumber: `${baseChapterNumber}-pending`,
            baseChapterNumber,
            branchId: `${fresh.branchId}-pending-${new mongoose.Types.ObjectId()}`,
            parentChapter: fresh._id,
            branchType: 'pending',
            branchOwner: fresh.branchOwner, // The parent's owner reviews it
        }], { session });

        const [mergeRequest] = await MergeRequest.create([{
            story: input.storyId,
            chapter: created._id,
            targetParent: fresh._id,
            submitter: user._id,
            status: 'pending',
        }], { session });
        return { chapterId: created._id as Types.ObjectId, mergeRequest };
    });

    // The reviewer used to find out only by opening the dashboard.
    await notifyBestEffort([{
        user: parent.branchOwner,
        type: 'merge_request_received',
        title: user.displayName || user.username,
        message: `pitched a chapter, "${input.title}", for "${story.title}". Review it in your dashboard.`,
        metadata: { storyId: story._id, mergeRequestId: mergeRequest._id, fromUserId: user._id },
    }], 'chapter create: pitch received');

    return { chapterId, extra: { mergeRequest, message: 'Chapter submitted for review' } };
}

/** Contributor self-publish: a fan-fiction chapter owned by the contributor. */
async function createFanfiction(input: CreateChapterInput, user: AuthUser, story: StoryDoc, parent: ParentChapter) {
    const chapterId = await runInTransaction(async (session) => {
        await loadContinuableParent(input.parentChapterId, session);
        await ensureUniqueTitleUnderParent(input.storyId, input.parentChapterId, input.title, session);
        return insertPublishedChild({
            session,
            storyId: input.storyId,
            parentId: parent._id,
            author: user._id,
            branchOwner: user._id,
            branchType: 'fanfiction',
            branchInfo: await getNextFanfictionBranch(parent._id, session),
            slugPrefix: story.slug || 'story',
            title: input.title,
            content: input.content,
        });
    });

    // "Someone continued your story" is the moment that brings authors back.
    const branchAudience = new Map(
        [story.author, parent.author]
            .filter((id) => !sameId(id, user._id))
            .map((id) => [id.toString(), id])
    );
    await notifyBestEffort(
        Array.from(branchAudience.values()).map((recipient) => ({
            user: recipient,
            type: 'new_branch',
            title: user.displayName || user.username,
            message: `continued "${story.title}" with an alternate chapter, "${input.title}".`,
            metadata: { storyId: story._id, chapterId, fromUserId: user._id },
        })),
        'chapter create: new branch'
    );
    // Their own followers too, minus anyone just told above.
    await notifyFollowers(user, {
        type: 'new_chapter',
        message: `continued "${story.title}" with "${input.title}".`,
        metadata: { storyId: story._id, chapterId },
    }, Array.from(branchAudience.keys()));

    return { chapterId, extra: {} };
}

/**
 * Creates every chapter after chapter 1. Three paths:
 *   - story author  -> canonical chapter, published immediately
 *   - contributor   -> pending chapter + merge request (`submitForMerge`)
 *   - contributor   -> fan-fiction chapter, published under their own ownership
 */
export async function createChapter(input: CreateChapterInput, user: AuthUser): Promise<CreatedChapter> {
    const { story, parent, isStoryAuthor } = await loadCreationTargets(input, user);
    const storyRef = { _id: story._id as Types.ObjectId, slug: story.slug };

    if (isStoryAuthor) {
        return { story: storyRef, ...await createCanonicalChapter(input, user, story, parent) };
    }

    const settings = story.collaborationSettings || {};
    if (settings.allowContributions === false) throw new HttpError(403, 'Contributions are disabled for this story');
    const allowed = settings.allowedContributors || [];
    if (allowed.length > 0 && !allowed.some((id) => sameId(id, user._id))) {
        throw new HttpError(403, 'You are not an allowed contributor for this story');
    }

    if (input.submitForMerge) {
        return { story: storyRef, ...await createPitch(input, user, story, parent) };
    }
    if (settings.requireApproval && input.branchType !== 'fanfiction') {
        throw new HttpError(400, 'This story requires approval for contributions. Please submit for review.');
    }
    return { story: storyRef, ...await createFanfiction(input, user, story, parent) };
}

export function getChapterWithAuthor(chapterId: Types.ObjectId | string) {
    return Chapter.findById(chapterId).populate('author', 'username displayName avatar').lean();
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
        .select('story author branchOwner parentChapter title slug content chapterNumber baseChapterNumber branchType stats createdAt isArchived anonymization')
        .populate('author', PUBLIC_AUTHOR_SELECT)
        .populate('branchOwner', PUBLIC_AUTHOR_SELECT)
        .populate('parentChapter', 'title slug _id chapterNumber')
        .populate<{ story: { _id: Types.ObjectId; title: string; slug: string; status: string; author: unknown } | null }>({
            path: 'story',
            select: 'title slug author status',
            populate: { path: 'author', select: `_id ${PUBLIC_AUTHOR_SELECT}` },
        })
        .lean();

    const notFound = new HttpError(404, 'Chapter not found');
    if (!raw) throw notFound;
    if (!raw.isArchived && await hasArchivedAncestor(raw._id)) throw notFound;

    const viewerId = viewer ? viewer._id.toString() : null;
    const chapterAuthorId = idString(raw.author) || '';
    const storyAuthorId = idString(raw.story?.author);
    const isInvolved = !!viewerId && (viewerId === chapterAuthorId || viewerId === storyAuthorId);

    if (raw.story?.status !== 'published' && !isInvolved) throw notFound;
    if (raw.isArchived && !canViewArchivedChapter({ chapterAuthorId, storyAuthorId, branchType: raw.branchType, viewerId })) {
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
        .filter((child) => !child.isArchived || canViewArchivedChapter({
            chapterAuthorId: idString(child.author) || '',
            storyAuthorId,
            branchType: child.branchType,
            viewerId,
        }))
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
        .populate<{ story: { _id: Types.ObjectId; title: string; slug: string; status: string; author: Types.ObjectId } | null }>('story', 'title slug status author')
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

import connectDB from '@/lib/mongodb';
import type { Types } from 'mongoose';
import User from '@/lib/models/User';
import Follow from '@/lib/models/Follow';
import Notification from '@/lib/models/Notification';
import Story from '@/lib/models/Story';
import Chapter from '@/lib/models/Chapter';
import type { AuthUser } from '@/lib/middleware/auth';
import { HttpError, runInTransaction } from '@/lib/api/transaction';
import { takePage } from '@/lib/api/paginate';
import { pushSoon } from '@/lib/api/notify';
import { escapeRegExp } from '@/lib/api/validation';
import { buildCaseInsensitiveUsernameRegex, findUserByUsername, findUserByUsernameOrId } from '@/lib/api/user-lookup';
import { ensureUniqueUsername } from '@/lib/auth/google';
import { getPublicUserVisibilityFilter, isInternalOnlyUser, shouldHideUserFromPublic } from '@/lib/utils/anonymization';
import { sameId } from '@/lib/utils/ids';
import { log } from '@/lib/log';

export type PublicProfileMetadata = {
    username: string;
    displayName: string;
    bio?: string;
    avatar?: string;
};

/**
 * Minimal profile lookup for generateMetadata.
 *
 * Applies the same visibility filter the public API uses, so a banned,
 * disabled, admin or system account never gets a shareable social card — and
 * `null` is returned rather than a partial record, letting the caller emit
 * noindex instead of confirming the handle exists.
 */
export async function getPublicProfileForMetadata(username: string): Promise<PublicProfileMetadata | null> {
    const normalized = username?.trim();
    if (!normalized) return null;

    try {
        await connectDB();
        const user = await User.findOne({
            ...getPublicUserVisibilityFilter(),
            username: normalized,
        })
            .select('username displayName bio avatar')
            .collation({ locale: 'en', strength: 2 }) // case-insensitive, index-friendly
            .lean();

        if (!user) return null;

        return {
            username: user.username,
            displayName: user.displayName,
            bio: user.bio,
            avatar: user.avatar,
        };
    } catch (error) {
        // Metadata must never take the page down; fall back to the generic card.
        log.error('users.profile_metadata_failed', { error });
        return null;
    }
}

/** Ids of the accounts `userId` follows. */
export async function getFollowedIds(userId: Types.ObjectId | string, limit?: number): Promise<Types.ObjectId[]> {
    const query = Follow.find({ follower: userId }).select('following').lean();
    if (limit) query.limit(limit);
    return (await query).map((doc) => doc.following);
}

/** Which of `ids` the viewer follows, as a set of id strings. Empty for anonymous viewers. */
export async function getFollowingSet(
    viewerId: Types.ObjectId | string | null | undefined,
    ids: (Types.ObjectId | string)[],
): Promise<Set<string>> {
    if (!viewerId || ids.length === 0) return new Set();
    const docs = await Follow.find({ follower: viewerId, following: { $in: ids } })
        .select('following')
        .lean();
    return new Set(docs.map((doc) => doc.following.toString()));
}

/** 404 for unknown accounts and for ones hidden from the public (banned, internal). */
async function requirePublicUser(username: string, select?: string) {
    const user = await findUserByUsername(username, select);
    if (!user || shouldHideUserFromPublic(user)) throw new HttpError(404, 'User not found');
    return user;
}

/** A public profile with activity and social stats, and whether the viewer follows it. */
export async function getPublicProfile(usernameOrId: string, viewer: AuthUser | null) {
    // One `$or` query (anchored case-insensitive username, or id) instead of a
    // three-step ladder; usernames cannot differ only by case, so none is lost.
    const user = await findUserByUsernameOrId(usernameOrId);
    if (!user || shouldHideUserFromPublic(user)) throw new HttpError(404, 'User not found');

    const [storyStats, chapterStats, canonicalContributions, followers, following, isFollowing] = await Promise.all([
        Story.aggregate<{ count: number; totalLikes: number; totalReads: number }>([
            { $match: { author: user._id } },
            {
                $group: {
                    _id: null,
                    count: { $sum: 1 },
                    totalLikes: { $sum: '$stats.totalLikes' },
                    totalReads: { $sum: '$stats.totalReads' },
                },
            },
        ]),
        Chapter.aggregate<{ count: number; totalLikes: number; branchesCreated: number }>([
            { $match: { author: user._id, isArchived: { $ne: true } } },
            {
                $group: {
                    _id: null,
                    count: { $sum: 1 },
                    totalLikes: { $sum: '$stats.likes' },
                    branchesCreated: { $sum: { $cond: [{ $eq: ['$branchType', 'fanfiction'] }, 1, 0] } },
                },
            },
        ]),
        // Canonical chapters written into other people's stories.
        Chapter.aggregate<{ count: number }>([
            { $match: { author: user._id, branchType: 'canonical', isArchived: { $ne: true } } },
            { $lookup: { from: 'stories', localField: 'story', foreignField: '_id', as: 'storyDoc' } },
            { $unwind: '$storyDoc' },
            { $match: { $expr: { $ne: ['$storyDoc.author', '$author'] } } },
            { $count: 'count' },
        ]),
        Follow.countDocuments({ following: user._id }),
        Follow.countDocuments({ follower: user._id }),
        viewer ? Follow.exists({ follower: viewer._id, following: user._id }) : null,
    ]);

    const stories = storyStats[0] || { count: 0, totalLikes: 0, totalReads: 0 };
    const chapters = chapterStats[0] || { count: 0, totalLikes: 0, branchesCreated: 0 };
    const isOwnProfile = !!viewer && sameId(viewer._id, user._id);

    return {
        _id: user._id,
        username: user.username,
        displayName: user.displayName,
        // SECURITY: only the owner sees their email.
        email: isOwnProfile ? user.email : undefined,
        role: user.role,
        bio: user.bio,
        avatar: user.avatar,
        location: user.location,
        website: user.website,
        achievements: user.achievements || [],
        stats: {
            storiesCreated: stories.count,
            chaptersWritten: chapters.count,
            totalLikes: (stories.totalLikes || 0) + (chapters.totalLikes || 0),
            totalReads: stories.totalReads || 0,
            branchesCreated: chapters.branchesCreated,
            canonicalContributions: canonicalContributions[0]?.count || 0,
        },
        socialStats: { followers, following },
        createdAt: user.createdAt,
        isFollowing: !!isFollowing,
    };
}

// An unbounded list would hand anyone the entire follower list of the most
// followed account in one response. Keyset pages keep all of it reachable and
// stay correct while the list grows: new rows land at the head.
const FOLLOW_PAGE_SIZE = 50;
const FOLLOW_CARD_SELECT = 'username displayName avatar bio moderation role visibility';

type FollowCard = { _id: Types.ObjectId; username: string; displayName: string; avatar?: string; bio?: string };

/** A page of who `username` follows (`following`) or is followed by (`followers`). */
export async function listFollowConnections(
    username: string,
    direction: 'followers' | 'following',
    cursor: string | null,
    viewer: AuthUser | null,
) {
    const user = await requirePublicUser(username, '_id moderation role visibility');
    // followers: rows where they are followed, showing the follower; following: the reverse.
    const [matchField, showField] =
        direction === 'followers' ? (['following', 'follower'] as const) : (['follower', 'following'] as const);

    const query: Record<string, unknown> = { [matchField]: user._id };
    if (cursor) query._id = { $lt: cursor };
    const docs = await Follow.find(query)
        .populate(showField, FOLLOW_CARD_SELECT)
        .sort({ _id: -1 })
        .limit(FOLLOW_PAGE_SIZE + 1)
        .lean();
    const { pageDocs, hasMore, nextCursor } = takePage(docs, FOLLOW_PAGE_SIZE);

    const people = pageDocs
        .map((doc) => doc[showField] as unknown as FollowCard)
        .filter((person) => !shouldHideUserFromPublic(person));
    const followed = await getFollowingSet(
        viewer?._id,
        people.map((person) => person._id.toString()),
    );

    return {
        [direction]: people.map((person) => ({
            _id: person._id,
            username: person.username,
            displayName: person.displayName,
            avatar: person.avatar,
            bio: person.bio,
            isFollowing: followed.has(person._id.toString()),
        })),
        hasMore,
        nextCursor,
    };
}

const WORKS_LIMIT = 50;

type WorkChapter = {
    _id: Types.ObjectId;
    chapterNumber: string;
    title: string;
    slug: string;
    branchType: string;
    parentChapter: unknown;
    isArchived?: boolean;
    createdAt: Date;
    story: {
        _id: Types.ObjectId;
        title: string;
        description: string;
        genre: string;
        tags: string[];
        stats: unknown;
        slug: string;
        status: string;
    } | null;
};

function toWork(chapter: WorkChapter, includeArchived: boolean) {
    const story = chapter.story;
    return {
        _id: chapter._id,
        chapterNumber: chapter.chapterNumber,
        title: chapter.title,
        slug: chapter.slug,
        branchType: chapter.branchType,
        parentChapter: chapter.parentChapter,
        ...(includeArchived ? { isArchived: chapter.isArchived } : {}),
        createdAt: chapter.createdAt,
        story: story
            ? {
                  _id: story._id,
                  title: story.title,
                  description: story.description,
                  genre: story.genre,
                  tags: story.tags,
                  stats: story.stats,
                  slug: story.slug,
              }
            : null,
    };
}

/**
 * Chapters `username` wrote into other people's stories, plus their fan-fiction.
 * The owner also sees their pending and archived ones (`contributions`); others
 * see only published work (`published`), and never anything in the user's own stories.
 */
export async function listUserWorks(username: string, mode: 'contributions' | 'published', viewer: AuthUser | null) {
    const user = await requirePublicUser(username);
    const ownStoryIds = (await Story.find({ author: user._id }).select('_id').lean()).map((s) => s._id);
    const canViewPrivate = mode === 'contributions' && !!viewer && sameId(viewer._id, user._id);

    const query: Record<string, unknown> = { author: user._id };
    if (mode === 'contributions') {
        query.$or = [{ story: { $nin: ownStoryIds } }, { branchType: 'fanfiction' }];
    }
    if (!canViewPrivate) {
        query.branchType = { $in: ['canonical', 'fanfiction'] };
        query.isArchived = { $ne: true };
    }

    const chapters = await Chapter.find(query)
        .select('_id chapterNumber title slug branchType createdAt story author parentChapter isArchived')
        .populate('story', 'title description genre tags stats slug status')
        .populate('author', 'username displayName')
        .populate('parentChapter', 'chapterNumber title slug')
        .sort({ createdAt: -1 })
        .limit(WORKS_LIMIT)
        .lean<WorkChapter[]>();

    const own = new Set(ownStoryIds.map(String));
    return chapters
        .filter((chapter) => {
            if (!chapter.story) return false;
            if (mode === 'published')
                return chapter.story.status === 'published' && !own.has(String(chapter.story._id));
            return canViewPrivate || chapter.story.status === 'published';
        })
        .map((chapter) => toWork(chapter, mode === 'contributions'));
}

/** Public accounts whose username or display name contains `q`, excluding the viewer. */
export async function searchUsers(q: string, limit: number, viewer: AuthUser | null) {
    // A leading-wildcard regex: no index serves it, so the route rate-limits it.
    const regex = new RegExp(escapeRegExp(q), 'i');
    const query: Record<string, unknown> = {
        $or: [{ username: { $regex: regex } }, { displayName: { $regex: regex } }],
        ...getPublicUserVisibilityFilter(),
    };
    if (viewer) query._id = { $ne: viewer._id };

    const users = await User.find(query).select('_id username displayName avatar').limit(limit).lean();
    const followed = await getFollowingSet(
        viewer?._id,
        users.map((u) => u._id),
    );
    return users.map((u) => ({
        _id: u._id.toString(),
        username: u.username,
        displayName: u.displayName,
        avatar: u.avatar,
        isFollowing: followed.has(u._id.toString()),
    }));
}

/** Whether `username` is free for the viewer (case-insensitive, any account), with one free alternative when not. */
export async function checkUsername(username: string, viewer: AuthUser | null) {
    const owner = await User.findOne({ username: { $regex: buildCaseInsensitiveUsernameRegex(username) } })
        .select('_id')
        .lean();
    if (!owner || sameId(owner._id, viewer?._id)) return { available: true, suggestions: [] };
    const free = await ensureUniqueUsername(username);
    return { available: false, suggestions: free.toLowerCase() === username.toLowerCase() ? [] : [free] };
}

const ONE_DAY_MS = 24 * 60 * 60 * 1000;

/**
 * Follows or unfollows `targetUsername`. Sends at most one "new follower"
 * notification per follower per day, so follow/unfollow/follow never spams.
 * Returns the new state and the counts as of this write.
 */
export async function toggleFollow(currentUser: AuthUser, targetUsername: string) {
    if (isInternalOnlyUser(currentUser)) throw new HttpError(403, 'This account cannot use public social features');

    const { notified, ...result } = await runInTransaction(async (session) => {
        const target = await User.findOne(
            { username: { $regex: buildCaseInsensitiveUsernameRegex(targetUsername) } },
            null,
            { session },
        );
        if (!target || shouldHideUserFromPublic(target)) throw new HttpError(404, 'User not found');
        if (currentUser._id.equals(target._id)) throw new HttpError(400, 'Cannot follow yourself');

        const existing = await Follow.findOneAndDelete(
            { follower: currentUser._id, following: target._id },
            { session },
        );
        let notified: Types.ObjectId | null = null;
        if (!existing) {
            try {
                await Follow.create([{ follower: currentUser._id, following: target._id }], { session });
            } catch (error) {
                // A racing request followed first; the outcome is the same.
                if ((error as { code?: number }).code !== 11000) throw error;
            }
            const alreadyNotified = await Notification.exists({
                user: target._id,
                type: 'new_follower',
                'metadata.fromUserId': currentUser._id,
                createdAt: { $gte: new Date(Date.now() - ONE_DAY_MS) },
            }).session(session);
            if (!alreadyNotified) {
                notified = target._id;
                await Notification.create(
                    [
                        {
                            user: target._id,
                            type: 'new_follower',
                            title: 'New follower',
                            message: `${currentUser.displayName || currentUser.username} started following you.`,
                            read: false,
                            metadata: { fromUserId: currentUser._id },
                        },
                    ],
                    { session },
                );
            }
        }

        // Counted inside the transaction so the numbers match the write.
        const [followersCount, followingCount] = await Promise.all([
            Follow.countDocuments({ following: target._id }).session(session),
            Follow.countDocuments({ follower: currentUser._id }).session(session),
        ]);
        return { isFollowing: !existing, followersCount, followingCount, notified };
    });

    if (notified) pushSoon([notified]);
    return result;
}

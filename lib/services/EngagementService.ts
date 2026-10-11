import Story from '@/lib/models/Story';
import Chapter from '@/lib/models/Chapter';
import Like from '@/lib/models/Like';
import Bookmark from '@/lib/models/Bookmark';
import Comment from '@/lib/models/Comment';
import type { ClientSession } from 'mongoose';
import { hasArchivedAncestor } from '@/lib/utils/archive';
import { HttpError, runInTransaction } from '@/lib/api/transaction';

type TargetType = 'story' | 'chapter';

type StatField =
    | 'stats.totalLikes'
    | 'stats.totalReads'
    | 'stats.likes'
    | 'stats.reads'
    | 'stats.comments';

async function safeDecrement(model: typeof Story | typeof Chapter, id: string, field: StatField, amount: number, session?: ClientSession) {
    if (amount >= 0) return;
    const targetModel = model as any;
    await targetModel.findOneAndUpdate(
        { _id: id },
        [
            {
                $set: {
                    [field]: {
                        $max: [
                            0,
                            {
                                $add: [
                                    { $ifNull: [`$${field}`, 0] },
                                    amount,
                                ],
                            },
                        ],
                    },
                },
            },
        ],
        // Mongoose 9 no longer auto-detects aggregation-pipeline updates; without
        // this flag it throws "Cannot pass an array to query updates". This path
        // powers every stat decrement (unlike, un-bookmark, un-read, etc.).
        { updatePipeline: true, session }
    );
}

export class EngagementService {
    static async ensureStoryExists(storyId: string, viewerId?: string | null, session?: ClientSession) {
        const story: any = await Story.findById(storyId).select('_id author status stats.totalReads').session(session ?? null).lean();
        if (!story) return null;
        if (story.status !== 'published') {
            const viewer = viewerId ? viewerId.toString() : null;
            if (!viewer || story.author?.toString() !== viewer) {
                return null;
            }
        }
        return story;
    }

    static async ensureChapterExists(chapterId: string, viewerId?: string | null, session?: ClientSession) {
        const chapter: any = await Chapter.findById(chapterId).select('_id story author isArchived branchType stats.reads').session(session ?? null).lean();
        // Pending submissions are unpublished drafts under review: nobody can
        // like, bookmark or comment on them.
        if (!chapter || chapter.isArchived || chapter.branchType === 'pending') return null;
        if (await hasArchivedAncestor(chapter._id, session)) return null;
        const story: any = await Story.findById(chapter.story).select('_id author status').session(session ?? null).lean();
        if (!story) return null;
        if (story.status !== 'published') {
            const viewer = viewerId ? viewerId.toString() : null;
            const canView = !!viewer && (
                story.author?.toString() === viewer ||
                chapter.author?.toString() === viewer
            );
            if (!canView) {
                return null;
            }
        }
        return chapter;
    }

    static async ensureCommentThreadVisible(commentId: string, viewerId?: string | null, session?: ClientSession) {
        const visited = new Set<string>();
        let currentId = commentId;
        while (currentId && visited.size < 100) {
            if (visited.has(currentId)) return false;
            visited.add(currentId);
            const comment = await Comment.findById(currentId).select('targetType targetId').session(session ?? null).lean();
            if (!comment) return false;
            if (comment.targetType === 'story') {
                return !!await this.ensureStoryExists(String(comment.targetId), viewerId, session);
            }
            if (comment.targetType === 'chapter') {
                return !!await this.ensureChapterExists(String(comment.targetId), viewerId, session);
            }
            if (comment.targetType !== 'comment') return false;
            currentId = String(comment.targetId);
        }
        return false;
    }

    static async setLike(userId: string, targetType: TargetType, targetId: string, desired?: boolean) {
        return runInTransaction(async (session) => {
            const target = targetType === 'story'
                ? await this.ensureStoryExists(targetId, userId, session)
                : await this.ensureChapterExists(targetId, userId, session);
            if (!target) throw new HttpError(404, 'Content not found');
            const filter = { user: userId, targetType, target: targetId };
            const existing = await Like.findOne(filter).session(session);
            const liked = desired ?? !existing;
            if (liked === !!existing) return liked;

            if (liked) {
                await Like.create([filter], { session });
            } else {
                await Like.deleteOne({ _id: existing!._id }).session(session);
            }
            const field = targetType === 'story' ? 'stats.totalLikes' : 'stats.likes';
            const update = [{ $set: { [field]: { $max: [0, { $add: [{ $ifNull: [`$${field}`, 0] }, liked ? 1 : -1] }] } } }];
            const options = { session, updatePipeline: true };
            if (targetType === 'story') {
                await Story.updateOne({ _id: targetId }, update, options);
            } else {
                await Chapter.updateOne({ _id: targetId }, update, options);
            }
            return liked;
        });
    }

    static async incrementStoryLikes(storyId: string, delta: number) {
        if (delta < 0) {
            await safeDecrement(Story, storyId, 'stats.totalLikes', delta);
            return;
        }
        await Story.findByIdAndUpdate(storyId, { $inc: { 'stats.totalLikes': delta } });
    }

    static async incrementStoryReads(storyId: string, delta: number) {
        if (delta < 0) {
            await safeDecrement(Story, storyId, 'stats.totalReads', delta);
            return;
        }
        await Story.findByIdAndUpdate(storyId, { $inc: { 'stats.totalReads': delta } });
    }

    static async incrementChapterLikes(chapterId: string, delta: number) {
        if (delta < 0) {
            await safeDecrement(Chapter, chapterId, 'stats.likes', delta);
            return;
        }
        await Chapter.findByIdAndUpdate(chapterId, { $inc: { 'stats.likes': delta } });
    }

    static async incrementChapterReads(chapterId: string, delta: number) {
        if (delta < 0) {
            await safeDecrement(Chapter, chapterId, 'stats.reads', delta);
            return;
        }
        await Chapter.findByIdAndUpdate(chapterId, { $inc: { 'stats.reads': delta } });
    }

    static async incrementChapterComments(chapterId: string, delta: number, session?: ClientSession) {
        if (delta < 0) {
            await safeDecrement(Chapter, chapterId, 'stats.comments', delta, session);
            return;
        }
        await Chapter.findByIdAndUpdate(chapterId, { $inc: { 'stats.comments': delta } }, { session });
    }

    static async getEngagementFlags(userId: string, targetType: TargetType, targetIds: string[]) {
        if (targetIds.length === 0) {
            return { liked: new Set<string>(), bookmarked: new Set<string>() };
        }

        const filter = { user: userId, targetType, target: { $in: targetIds } };
        const [userLikes, userBookmarks] = await Promise.all([
            Like.find(filter).select('target').lean(),
            Bookmark.find(filter).select('target').lean(),
        ]);

        return {
            liked: new Set(userLikes.map((like: any) => like.target.toString())),
            bookmarked: new Set(userBookmarks.map((bookmark: any) => bookmark.target.toString())),
        };
    }
}

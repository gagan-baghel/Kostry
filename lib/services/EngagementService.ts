import Story from '@/lib/models/Story';
import Chapter from '@/lib/models/Chapter';
import Like from '@/lib/models/Like';
import Bookmark from '@/lib/models/Bookmark';

type TargetType = 'story' | 'chapter';

type StatField =
    | 'stats.totalLikes'
    | 'stats.totalReads'
    | 'stats.likes'
    | 'stats.reads'
    | 'stats.comments';

async function safeDecrement(model: typeof Story | typeof Chapter, id: string, field: StatField, amount: number) {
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
        { updatePipeline: true }
    );
}

export class EngagementService {
    static async ensureStoryExists(storyId: string, viewerId?: string | null) {
        const story: any = await Story.findById(storyId).select('_id author status').lean();
        if (!story) return null;
        if (story.status !== 'published') {
            const viewer = viewerId ? viewerId.toString() : null;
            if (!viewer || story.author?.toString() !== viewer) {
                return null;
            }
        }
        return story;
    }

    static async ensureChapterExists(chapterId: string, viewerId?: string | null) {
        const chapter: any = await Chapter.findById(chapterId).select('_id story author isArchived').lean();
        if (!chapter || chapter.isArchived) return null;
        const story: any = await Story.findById(chapter.story).select('_id author status').lean();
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

    static async incrementChapterComments(chapterId: string, delta: number) {
        if (delta < 0) {
            await safeDecrement(Chapter, chapterId, 'stats.comments', delta);
            return;
        }
        await Chapter.findByIdAndUpdate(chapterId, { $inc: { 'stats.comments': delta } });
    }

    static async getEngagementFlags(userId: string, targetType: TargetType, targetIds: string[]) {
        if (targetIds.length === 0) {
            return { liked: new Set<string>(), bookmarked: new Set<string>() };
        }

        if (targetType === 'story') {
            const [userLikes, userBookmarks] = await Promise.all([
                Like.find({ user: userId, targetType: 'story', target: { $in: targetIds } })
                    .select('target')
                    .lean(),
                Bookmark.find({ user: userId, targetType: 'story', target: { $in: targetIds } })
                    .select('target')
                    .lean(),
            ]);

            return {
                liked: new Set(userLikes.map((like: any) => like.target.toString())),
                bookmarked: new Set(userBookmarks.map((bookmark: any) => bookmark.target.toString())),
            };
        }

        const [userLikes, userBookmarks] = await Promise.all([
            Like.find({ user: userId, targetType: 'chapter', target: { $in: targetIds } })
                .select('target')
                .lean(),
            Bookmark.find({ user: userId, targetType: 'chapter', target: { $in: targetIds } })
                .select('target')
                .lean(),
        ]);

        return {
            liked: new Set(userLikes.map((like: any) => like.target.toString())),
            bookmarked: new Set(userBookmarks.map((bookmark: any) => bookmark.target.toString())),
        };
    }
}

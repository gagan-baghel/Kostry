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
        ]
    );
}

export class EngagementService {
    static async ensureStoryExists(storyId: string) {
        return Story.findById(storyId).select('_id').lean();
    }

    static async ensureChapterExists(chapterId: string) {
        const chapter = await Chapter.findById(chapterId).select('_id story isArchived').lean();
        if (!chapter || (chapter as any).isArchived) return null;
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
                Like.find({ user: userId, targetType: { $in: ['Story', 'story'] }, target: { $in: targetIds } })
                    .select('target')
                    .lean(),
                Bookmark.find({ user: userId, targetType: { $in: ['Story', 'story'] }, target: { $in: targetIds } })
                    .select('target')
                    .lean(),
            ]);

            return {
                liked: new Set(userLikes.map((like: any) => like.target.toString())),
                bookmarked: new Set(userBookmarks.map((bookmark: any) => bookmark.target.toString())),
            };
        }

        const [userLikes, userBookmarks] = await Promise.all([
            Like.find({ user: userId, targetType: { $in: ['Chapter', 'chapter'] }, target: { $in: targetIds } })
                .select('target')
                .lean(),
            Bookmark.find({ user: userId, targetType: { $in: ['Chapter', 'chapter'] }, target: { $in: targetIds } })
                .select('target')
                .lean(),
        ]);

        return {
            liked: new Set(userLikes.map((like: any) => like.target.toString())),
            bookmarked: new Set(userBookmarks.map((bookmark: any) => bookmark.target.toString())),
        };
    }
}

import mongoose, { Schema, Document, Model } from 'mongoose';

/**
 * One reader's relationship with one story: the signals the recommendation
 * engine needs that no other collection records.
 *
 * Likes, bookmarks and follows already have their own collections; what was
 * missing is who read what (the story counters are anonymous totals), how far
 * they got, what the feed has already shown them, and what they asked to see
 * less of. Keeping it to one document per reader × story means one upsert per
 * event and one indexed lookup per candidate.
 */
export interface IStoryInteraction extends Document {
    user: mongoose.Types.ObjectId;
    story: mongoose.Types.ObjectId;
    /** Story page opens. */
    views: number;
    /** Chapter opens. */
    chapterReads: number;
    /** Chapters read for long enough to count as reading, not skimming. */
    dwells: number;
    lastReadAt?: Date | null;
    /** Times the For You feed served it in the current fatigue window. */
    servedCount: number;
    servedWindowStart?: Date | null;
    lastServedAt?: Date | null;
    notInterestedAt?: Date | null;
    createdAt: Date;
    updatedAt: Date;
}

const StoryInteractionSchema = new Schema<IStoryInteraction>(
    {
        user: { type: Schema.Types.ObjectId, ref: 'User', required: true },
        story: { type: Schema.Types.ObjectId, ref: 'Story', required: true },
        views: { type: Number, default: 0, min: 0 },
        chapterReads: { type: Number, default: 0, min: 0 },
        dwells: { type: Number, default: 0, min: 0 },
        lastReadAt: { type: Date, default: null },
        servedCount: { type: Number, default: 0, min: 0 },
        servedWindowStart: { type: Date, default: null },
        lastServedAt: { type: Date, default: null },
        notInterestedAt: { type: Date, default: null },
    },
    { timestamps: true },
);

StoryInteractionSchema.index({ user: 1, story: 1 }, { unique: true });
// Read-through per story: how many readers kept going.
StoryInteractionSchema.index({ story: 1 });
// The viewer's reading history, newest first (interest profile).
StoryInteractionSchema.index({ user: 1, lastReadAt: -1 });
// Stories the viewer dismissed, which every feed build filters out.
StoryInteractionSchema.index(
    { user: 1, notInterestedAt: 1 },
    { name: 'user_1_not_interested', partialFilterExpression: { notInterestedAt: { $type: 'date' } } },
);

const StoryInteraction: Model<IStoryInteraction> =
    mongoose.models.StoryInteraction || mongoose.model<IStoryInteraction>('StoryInteraction', StoryInteractionSchema);

export default StoryInteraction;

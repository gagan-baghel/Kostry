import mongoose, { Schema, Document, Model } from 'mongoose';

export interface IBookmark extends Document {
    user: mongoose.Types.ObjectId;
    targetType: 'Chapter' | 'Story';
    target: mongoose.Types.ObjectId;
    createdAt: Date;
}

const BookmarkSchema = new Schema<IBookmark>(
    {
        user: {
            type: Schema.Types.ObjectId,
            ref: 'User',
            required: true,
        },
        targetType: {
            type: String,
            enum: ['Chapter', 'Story'],
            required: true,
        },
        target: {
            type: Schema.Types.ObjectId,
            refPath: 'targetType',
            required: true,
        },
    },
    {
        timestamps: true,
    }
);

// Compound unique index to prevent duplicate bookmarks
BookmarkSchema.index({ user: 1, targetType: 1, target: 1 }, { unique: true });
BookmarkSchema.index({ user: 1, targetType: 1 });
BookmarkSchema.index({ target: 1, targetType: 1 });

// PERFORMANCE: Additional indexes for faster queries
BookmarkSchema.index({ target: 1, createdAt: -1 }); // For recent bookmarks on a story/chapter
BookmarkSchema.index({ user: 1, createdAt: -1 }); // For user's bookmark history

const Bookmark: Model<IBookmark> = mongoose.models.Bookmark || mongoose.model<IBookmark>('Bookmark', BookmarkSchema);

export default Bookmark;

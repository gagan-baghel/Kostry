import mongoose, { Schema, Document, Model } from 'mongoose';

export interface ILike extends Document {
    user: mongoose.Types.ObjectId;
    targetType: 'chapter' | 'story';
    target: mongoose.Types.ObjectId;
    createdAt: Date;
}

const LikeSchema = new Schema<ILike>(
    {
        user: {
            type: Schema.Types.ObjectId,
            ref: 'User',
            required: true,
        },
        targetType: {
            type: String,
            enum: ['chapter', 'story'],
            required: true,
        },
        target: {
            type: Schema.Types.ObjectId,
            required: true,
        },
    },
    {
        timestamps: true,
    },
);

// Compound unique index to prevent duplicate likes
LikeSchema.index({ user: 1, targetType: 1, target: 1 }, { unique: true });
LikeSchema.index({ target: 1, targetType: 1 });

// Indexes for performance
LikeSchema.index({ target: 1, createdAt: -1 }); // For recent likes on a story/chapter
LikeSchema.index({ user: 1, targetType: 1, createdAt: -1 }); // For user's like history by type

const Like: Model<ILike> = mongoose.models.Like || mongoose.model<ILike>('Like', LikeSchema);

export default Like;

import mongoose, { Schema, Document, Model } from 'mongoose';

export interface IFollow extends Document {
    follower: mongoose.Types.ObjectId; // User who is following
    following: mongoose.Types.ObjectId; // User being followed
    createdAt: Date;
}

const FollowSchema = new Schema<IFollow>(
    {
        follower: {
            type: Schema.Types.ObjectId,
            ref: 'User',
            required: true,
        },
        following: {
            type: Schema.Types.ObjectId,
            ref: 'User',
            required: true,
        },
    },
    {
        timestamps: true,
    }
);

// Compound unique index to prevent duplicate follows
FollowSchema.index({ follower: 1, following: 1 }, { unique: true });

// Indexes for efficient queries
FollowSchema.index({ following: 1 }); // Get followers of a user
FollowSchema.index({ follower: 1 }); // Get users a user is following
FollowSchema.index({ follower: 1, createdAt: -1 }); // Get recent follows by a user
FollowSchema.index({ following: 1, createdAt: -1 }); // Get recent followers of a user

const Follow: Model<IFollow> = mongoose.models.Follow || mongoose.model<IFollow>('Follow', FollowSchema);

export default Follow;

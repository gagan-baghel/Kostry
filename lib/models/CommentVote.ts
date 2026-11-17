import mongoose, { Schema, Document, Model } from 'mongoose';

export interface ICommentVote extends Document {
    user: mongoose.Types.ObjectId;
    comment: mongoose.Types.ObjectId;
    value: 1 | -1;
    createdAt: Date;
    updatedAt: Date;
}

const CommentVoteSchema = new Schema<ICommentVote>(
    {
        user: {
            type: Schema.Types.ObjectId,
            ref: 'User',
            required: true,
        },
        comment: {
            type: Schema.Types.ObjectId,
            ref: 'Comment',
            required: true,
        },
        value: {
            type: Number,
            enum: [1, -1],
            required: true,
        },
    },
    {
        timestamps: true,
    },
);

CommentVoteSchema.index({ user: 1, comment: 1 }, { unique: true });
CommentVoteSchema.index({ comment: 1, value: 1 });

const CommentVote: Model<ICommentVote> =
    mongoose.models.CommentVote || mongoose.model<ICommentVote>('CommentVote', CommentVoteSchema);

export default CommentVote;

import mongoose, { Schema, Document, Model } from 'mongoose';

export interface IComment extends Document {
    targetType: 'story' | 'chapter' | 'comment';
    targetId: mongoose.Types.ObjectId;
    author: mongoose.Types.ObjectId;
    content: string;
    parentComment?: mongoose.Types.ObjectId; // For nested replies
    likes: number;
    createdAt: Date;
    updatedAt: Date;
}

const CommentSchema = new Schema<IComment>(
    {
        targetType: {
            type: String,
            enum: ['story', 'chapter', 'comment'],
            required: true,
        },
        targetId: {
            type: Schema.Types.ObjectId,
            required: true,
            refPath: 'targetType',
        },
        author: {
            type: Schema.Types.ObjectId,
            ref: 'User',
            required: true,
        },
        content: {
            type: String,
            required: true,
            maxlength: 2000,
        },
        parentComment: {
            type: Schema.Types.ObjectId,
            ref: 'Comment',
        },
        likes: {
            type: Number,
            default: 0,
        },
    },
    {
        timestamps: true,
    },
);

// Indexes
CommentSchema.index({ targetType: 1, targetId: 1, createdAt: -1 });
CommentSchema.index({ author: 1 });
CommentSchema.index({ parentComment: 1 });

// New indexes for performance
CommentSchema.index({ targetId: 1, parentComment: 1 }); // For threaded comments
CommentSchema.index({ targetId: 1, createdAt: -1 }); // For paginated comment lists

const Comment: Model<IComment> = mongoose.models.Comment || mongoose.model<IComment>('Comment', CommentSchema);

export default Comment;

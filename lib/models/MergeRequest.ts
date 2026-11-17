import mongoose, { Schema, Document, Model } from 'mongoose';

export interface IMergeRequest extends Document {
    story: mongoose.Types.ObjectId;
    chapter: mongoose.Types.ObjectId;
    targetParent: mongoose.Types.ObjectId;
    submitter: mongoose.Types.ObjectId;
    status: 'pending' | 'accepted' | 'rejected' | 'self-published';
    reviewNotes?: string;
    communityVotes: {
        upvotes: number;
        downvotes: number;
        voters: mongoose.Types.ObjectId[];
    };
    qualityScore?: number;
    createdAt: Date;
    decidedAt?: Date;
    updatedAt: Date;
}

const MergeRequestSchema = new Schema<IMergeRequest>(
    {
        story: {
            type: Schema.Types.ObjectId,
            ref: 'Story',
            required: true,
        },
        chapter: {
            type: Schema.Types.ObjectId,
            ref: 'Chapter',
            required: true,
        },
        targetParent: {
            type: Schema.Types.ObjectId,
            ref: 'Chapter',
            required: true,
        },
        submitter: {
            type: Schema.Types.ObjectId,
            ref: 'User',
            required: true,
        },
        status: {
            type: String,
            enum: ['pending', 'accepted', 'rejected', 'self-published'],
            default: 'pending',
        },
        reviewNotes: {
            type: String,
            maxlength: 1000,
        },
        communityVotes: {
            upvotes: {
                type: Number,
                default: 0,
            },
            downvotes: {
                type: Number,
                default: 0,
            },
            voters: [
                {
                    type: Schema.Types.ObjectId,
                    ref: 'User',
                },
            ],
        },
        qualityScore: {
            type: Number,
            min: 0,
            max: 100,
        },
        decidedAt: {
            type: Date,
        },
    },
    {
        timestamps: true,
    },
);

// Indexes
MergeRequestSchema.index({ story: 1, status: 1 });
MergeRequestSchema.index({ submitter: 1, status: 1 });
MergeRequestSchema.index({ targetParent: 1 });
MergeRequestSchema.index({ status: 1, createdAt: -1 });
MergeRequestSchema.index(
    { story: 1, targetParent: 1, submitter: 1 },
    { unique: true, name: 'one_pending_submission_per_parent', partialFilterExpression: { status: 'pending' } },
);

// Prevent overwrite err in dev mode
if (process.env.NODE_ENV === 'development' && mongoose.models.MergeRequest) {
    delete mongoose.models.MergeRequest;
}

const MergeRequest: Model<IMergeRequest> =
    mongoose.models.MergeRequest || mongoose.model<IMergeRequest>('MergeRequest', MergeRequestSchema);

export default MergeRequest;

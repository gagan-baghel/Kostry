import mongoose, { Schema, Document, Model } from 'mongoose';

export interface IStory extends Document {
    title: string;
    slug: string;
    description: string;
    author: mongoose.Types.ObjectId;
    genre: string;
    tags: string[];
    coverImage?: string;
    status: 'draft' | 'published' | 'archived';
    collaborationSettings: {
        allowContributions: boolean;
        requireApproval: boolean;
        allowedContributors?: mongoose.Types.ObjectId[];
    };
    stats: {
        totalChapters: number;
        totalBranches: number;
        totalReads: number;
        totalLikes: number;
    };
    createdAt: Date;
    updatedAt: Date;
}

const StorySchema = new Schema<IStory>(
    {
        title: {
            type: String,
            required: true,
            trim: true,
            maxlength: 200,
        },
        slug: {
            type: String,
            required: true,
            unique: true,
            index: true,
        },
        description: {
            type: String,
            required: true,
            maxlength: 2000,
        },
        author: {
            type: Schema.Types.ObjectId,
            ref: 'User',
            required: true,
        },
        genre: {
            type: String,
            required: true,
            trim: true,
        },
        tags: [
            {
                type: String,
                trim: true,
            },
        ],
        coverImage: {
            type: String,
        },
        status: {
            type: String,
            enum: ['draft', 'published', 'archived'],
            default: 'draft',
        },
        collaborationSettings: {
            allowContributions: {
                type: Boolean,
                default: true,
            },
            requireApproval: {
                type: Boolean,
                default: true,
            },
            allowedContributors: [
                {
                    type: Schema.Types.ObjectId,
                    ref: 'User',
                },
            ],
        },
        stats: {
            totalChapters: {
                type: Number,
                default: 0,
                min: 0,
            },
            totalBranches: {
                type: Number,
                default: 0,
                min: 0,
            },
            totalReads: {
                type: Number,
                default: 0,
                min: 0,
            },
            totalLikes: {
                type: Number,
                default: 0,
                min: 0,
            },
        },
    },
    {
        timestamps: true,
    },
);

// Indexes for efficient querying
StorySchema.index({ author: 1, status: 1 });
StorySchema.index({ genre: 1 });
StorySchema.index({ status: 1, createdAt: -1 });
StorySchema.index({ title: 'text', description: 'text' });

// New compound indexes for trending and feed queries
StorySchema.index({ status: 1, genre: 1, createdAt: -1 }); // For filtered feeds
StorySchema.index({ 'stats.totalReads': -1 }); // For trending by reads
StorySchema.index({ 'stats.totalLikes': -1 }); // For trending by likes
StorySchema.index({ 'stats.totalLikes': -1, 'stats.totalReads': -1, createdAt: -1 }); // For combined trending algorithm
StorySchema.index({ tags: 1 }); // Recommendation retrieval by the viewer's favourite tags

const Story: Model<IStory> = mongoose.models.Story || mongoose.model<IStory>('Story', StorySchema);

export default Story;

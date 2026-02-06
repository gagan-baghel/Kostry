import mongoose, { Schema, Document, Model } from 'mongoose';
import { normalizeTitle } from '@/lib/utils/normalize-title';

export interface IChapter extends Document {
    story: mongoose.Types.ObjectId;
    author: mongoose.Types.ObjectId;
    title: string;
    titleNormalized: string;
    slug: string;
    content: string;
    chapterNumber: string; // Full branch path: "1", "2.1", "3.A", etc.
    baseChapterNumber: number; // Sequential number: 1, 2, 3, etc.
    branchId: string;
    parentChapter: mongoose.Types.ObjectId | null;
    branchType: 'canonical' | 'fanfiction' | 'pending' | 'rejected';
    branchOwner: mongoose.Types.ObjectId;
    isLocked: boolean;
    canonicalBranchCounter: number; // Atomic counter for canonical children
    fanfictionBranchCounter: number; // Atomic counter for fan-fiction children
    rejectionMetadata?: {
        rejectedAt: Date;
        rejectedBy: mongoose.Types.ObjectId;
        reason?: string;
    };
    stats: {

        likes: number;
        reads: number;
        continuations: number;
    };
    createdAt: Date;
    updatedAt: Date;
}

const ChapterSchema = new Schema<IChapter>(
    {
        story: {
            type: Schema.Types.ObjectId,
            ref: 'Story',
            required: true,
        },
        author: {
            type: Schema.Types.ObjectId,
            ref: 'User',
            required: true,
        },
        title: {
            type: String,
            required: true,
            trim: true,
            maxlength: 200,
        },
        titleNormalized: {
            type: String,
            required: true,
            trim: true,
            default: function () {
                return normalizeTitle(this.title);
            },
        },
        slug: {
            type: String,
            required: true,
            index: true,
        },
        content: {
            type: String,
            required: true,
        },
        chapterNumber: {
            type: String, // Stores full branch path: "1", "2.1", "3.A"
            required: true,
        },
        baseChapterNumber: {
            type: Number, // Stores sequential number: 1, 2, 3
            required: true,
        },
        branchId: {
            type: String,
            required: true,
        },
        parentChapter: {
            type: Schema.Types.ObjectId,
            ref: 'Chapter',
            default: null,
        },
        branchType: {
            type: String,
            enum: ['canonical', 'fanfiction', 'pending', 'rejected'],
            required: true,
        },
        branchOwner: {
            type: Schema.Types.ObjectId,
            ref: 'User',
            required: true,
        },
        isLocked: {
            type: Boolean,
            default: false,
        },
        canonicalBranchCounter: {
            type: Number,
            default: 0,
            min: 0,
        },
        fanfictionBranchCounter: {
            type: Number,
            default: 0,
            min: 0,
        },
        rejectionMetadata: {
            rejectedAt: {
                type: Date,
            },
            rejectedBy: {
                type: Schema.Types.ObjectId,
                ref: 'User',
            },
            reason: {
                type: String,
                maxlength: 500,
            },
        },
        stats: {
            likes: {
                type: Number,
                default: 0,
                min: 0,
            },
            comments: {
                type: Number,
                default: 0,
                min: 0,
            },
            reads: {
                type: Number,
                default: 0,
                min: 0,
            },
            continuations: {
                type: Number,
                default: 0,
                min: 0,
            },
        },
    },
    {
        timestamps: true,
    }
);

// Indexes for efficient querying
ChapterSchema.index({ story: 1, branchId: 1 }, { unique: true }); // UNIQUE: Prevents duplicate branchIds
ChapterSchema.index({ story: 1, slug: 1 }, { unique: true }); // UNIQUE: Prevents duplicate slugs within a story
ChapterSchema.index(
    { story: 1, parentChapter: 1, titleNormalized: 1 },
    {
        unique: true,
        partialFilterExpression: { titleNormalized: { $type: 'string' } },
    }
); // UNIQUE: Prevents duplicate titles under same parent
ChapterSchema.index({ story: 1, baseChapterNumber: 1 });
ChapterSchema.index({ story: 1, chapterNumber: 1 });
ChapterSchema.index({ story: 1, parentChapter: 1 });
ChapterSchema.index({ parentChapter: 1 });
ChapterSchema.index({ author: 1 });
ChapterSchema.index({ branchType: 1 });

// New compound indexes for performance
ChapterSchema.index({ story: 1, branchType: 1, createdAt: -1 }); // For filtered chapter lists
ChapterSchema.index({ story: 1, baseChapterNumber: 1, branchType: 1 }); // For canonical chapter navigation and consistency validation

// Keep normalized title in sync
ChapterSchema.pre('save', function (next) {
    if (this.isModified('title') || !this.titleNormalized) {
        this.titleNormalized = normalizeTitle(this.title);
    }
    next();
});

ChapterSchema.pre('findOneAndUpdate', function (next) {
    const update = this.getUpdate() as any;
    if (!update) return next();

    const directTitle = update.title;
    const setTitle = update.$set?.title;
    const newTitle = typeof setTitle === 'string' ? setTitle : typeof directTitle === 'string' ? directTitle : null;

    if (newTitle) {
        if (!update.$set) update.$set = {};
        update.$set.titleNormalized = normalizeTitle(newTitle);
    }

    next();
});

// Virtual for getting children
ChapterSchema.virtual('children', {
    ref: 'Chapter',
    localField: '_id',
    foreignField: 'parentChapter',
});

// Methods
ChapterSchema.methods.lock = async function () {
    this.isLocked = true;
    return this.save();
};

// Static method to get next canonical branch ID
ChapterSchema.statics.getNextCanonicalBranchId = async function (
    parentBranchId: string,
    storyId: mongoose.Types.ObjectId
) {
    const parentChapter = await this.findOne({ story: storyId, branchId: parentBranchId });

    if (!parentChapter) {
        throw new Error('Parent chapter not found');
    }

    const canonicalChildren = await this.find({
        parentChapter: parentChapter._id,
        branchType: 'canonical',
    });

    const nextNumber = canonicalChildren.length + 1;
    return `${parentBranchId}.${nextNumber}`;
};

// Static method to get next fan-fiction branch ID
ChapterSchema.statics.getNextFanfictionBranchId = async function (
    parentBranchId: string,
    storyId: mongoose.Types.ObjectId
) {
    const parentChapter = await this.findOne({ story: storyId, branchId: parentBranchId });

    if (!parentChapter) {
        throw new Error('Parent chapter not found');
    }

    const fanfictionChildren = await this.find({
        parentChapter: parentChapter._id,
        branchType: { $in: ['fanfiction', 'independent'] },
    });

    const nextLetter = String.fromCharCode(65 + fanfictionChildren.length); // A, B, C, ...
    return `${parentBranchId}.${nextLetter}`;
};

// Prevent overwrite err in dev mode
if (process.env.NODE_ENV === 'development' && mongoose.models.Chapter) {
    delete mongoose.models.Chapter;
}
const Chapter: Model<IChapter> = mongoose.models.Chapter || mongoose.model<IChapter>('Chapter', ChapterSchema);

export default Chapter;

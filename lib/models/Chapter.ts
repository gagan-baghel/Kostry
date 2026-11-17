import mongoose, { Schema, Document, Model } from 'mongoose';
import { normalizeTitle } from '@/lib/utils/normalize-title';
import type { ChapterAnonymization } from '@/lib/utils/anonymization';

export interface IChapter extends Document {
    story: mongoose.Types.ObjectId;
    author: mongoose.Types.ObjectId;
    title: string;
    titleNormalized: string;
    slug: string;
    content: string;
    chapterNumber: string; // Display label: "1", "2.1", "3.A". Can repeat across parents.
    baseChapterNumber: number; // Sequential number: 1, 2, 3, etc.
    branchId: string; // Unique per story: "<parentId>:c2" / "<parentId>:f1" (root "1"; older chapters reuse their label)
    parentChapter: mongoose.Types.ObjectId | null;
    branchType: 'canonical' | 'fanfiction' | 'pending';
    branchOwner: mongoose.Types.ObjectId;
    isArchived: boolean;
    archivedExplicit: boolean;
    archivedAt?: Date | null;
    archivedBy?: mongoose.Types.ObjectId | null;
    isLocked: boolean; // Set once the chapter is continued; edits are not blocked by it (open product decision)
    canonicalBranchCounter: number; // Atomic counter for canonical children
    fanfictionBranchCounter: number; // Atomic counter for fan-fiction children
    stats: {

        likes: number;
        comments: number;
        reads: number;
        continuations: number;
    };
    /**
     * Not in the schema: written straight to the collection by the admin tool
     * when an author asks to be anonymized. Lean reads still return it.
     */
    anonymization?: ChapterAnonymization;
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
            type: String, // Display label: "1", "2.1", "3.A" (see lib/utils/branching.ts)
            required: true,
        },
        baseChapterNumber: {
            type: Number, // Stores sequential number: 1, 2, 3
            required: true,
            min: 1,
            // Chapter 1 is the story's single entry point: it has no parent, and
            // nothing with a parent may call itself chapter 1. The unique root
            // index stops a second parentless chapter; this stops a "1.1" hanging
            // off the root from posing as another chapter 1.
            validate: {
                validator: function (v: number) {
                    const { parentChapter } = this as { parentChapter?: unknown };
                    return (parentChapter == null) === (v === 1);
                },
                message: 'Only the root chapter can be chapter 1, and it cannot have a parent',
            },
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
            enum: ['canonical', 'fanfiction', 'pending'],
            required: true,
        },
        branchOwner: {
            type: Schema.Types.ObjectId,
            ref: 'User',
            required: true,
        },
        isArchived: {
            type: Boolean,
            default: false,
        },
        archivedExplicit: {
            type: Boolean,
            default: false,
        },
        archivedAt: {
            type: Date,
            default: null,
        },
        archivedBy: {
            type: Schema.Types.ObjectId,
            ref: 'User',
            default: null,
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
// UNIQUE: exactly one root chapter per story. Branching starts at chapter 2, so a
// story has a single entry point. The route guard checks for it too, but that is
// a read followed by a write and can be raced; this is the constraint that holds.
//
// The explicit name is load-bearing. Mongoose derives an index name from its key
// pattern, so this would be called `story_1` — and the deployed database still
// carries a plain `story_1` from an earlier revision of this schema, even though
// nothing declares it here any more. MongoDB rejects the build with
// IndexKeySpecsConflict ("An existing index has the same name as the requested
// index"), and because autoIndex only logs that failure, the constraint would
// silently not exist while looking like it did. A partial index on the same keys
// as a non-partial one is legal; colliding on the name is not.
//
// Verified against the cluster: under this name the index builds, rejects a
// second root for a story whether `parentChapter` is explicitly null or absent,
// and leaves non-root chapters insertable.
ChapterSchema.index(
    { story: 1 },
    {
        name: 'story_1_root_unique',
        unique: true,
        partialFilterExpression: { parentChapter: null },
    }
);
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
ChapterSchema.index({ author: 1, createdAt: -1 }); // Recommendations: recent branches by people the viewer follows
ChapterSchema.index({ createdAt: -1 }); // Recommendations: stories rising this week; the site-wide recent-chapters feed
ChapterSchema.index({ branchOwner: 1 }); // Merge-request dashboard: chapters this user reviews
ChapterSchema.index({ branchType: 1 });

// New compound indexes for performance
ChapterSchema.index({ story: 1, branchType: 1, createdAt: -1 }); // For filtered chapter lists
ChapterSchema.index({ story: 1, baseChapterNumber: 1, branchType: 1 }); // For canonical chapter navigation and consistency validation

// Keep normalized title in sync
ChapterSchema.pre('save', function () {
    if (this.isModified('title') || !this.titleNormalized) {
        this.titleNormalized = normalizeTitle(this.title);
    }
});

ChapterSchema.pre('findOneAndUpdate', function () {
    // Only plain update objects can carry a title (a pipeline update cannot).
    const raw = this.getUpdate();
    if (!raw || Array.isArray(raw)) return;
    const update = raw as { title?: unknown; $set?: { title?: unknown; titleNormalized?: string } };

    const directTitle = update.title;
    const setTitle = update.$set?.title;
    const newTitle = typeof setTitle === 'string' ? setTitle : typeof directTitle === 'string' ? directTitle : null;

    if (newTitle) {
        if (!update.$set) update.$set = {};
        update.$set.titleNormalized = normalizeTitle(newTitle);
    }

    return;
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



// Prevent overwrite err in dev mode
if (process.env.NODE_ENV === 'development' && mongoose.models.Chapter) {
    delete mongoose.models.Chapter;
}
const Chapter: Model<IChapter> = mongoose.models.Chapter || mongoose.model<IChapter>('Chapter', ChapterSchema);

export default Chapter;

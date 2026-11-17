import mongoose, { Schema, Document, Model } from 'mongoose';

export interface IUser extends Document {
    username: string;
    email: string;
    googleId?: string;
    displayName: string;
    onboardingCompletedAt?: Date | null;
    /**
     * Session generation counter. Every issued JWT carries the value that was
     * current when it was minted; `getAuthUser` rejects any token whose value no
     * longer matches. Incrementing this invalidates every outstanding session
     * for the user at once (logout, or any security event).
     */
    tokenVersion: number;
    dob?: Date;
    bio?: string;
    avatar?: string;
    location?: string;
    website?: string;
    role: 'reader' | 'writer' | 'moderator' | 'admin';
    visibility?: 'public' | 'staff-private' | 'system';
    achievements: string[];
    /**
     * Authors this user muted from their feeds (For You, Following, Who to
     * follow). Their stories stay reachable by link and on their profile.
     * Lives on the user because every authenticated request already loads it.
     */
    mutedAuthors?: mongoose.Types.ObjectId[];
    moderation?: {
        status: 'active' | 'muted' | 'suspended' | 'disabled' | 'banned';
        loginBlocked: boolean;
        disabledAt?: Date | null;
        disabledReason?: string | null;
        lastDisableActionId?: mongoose.Types.ObjectId | null;
        anonymizationPolicy?: 'PERMANENT' | 'REVERSIBLE';
        restoredAt?: Date | null;
    };
    createdAt: Date;
    updatedAt: Date;
}

const UserSchema = new Schema<IUser>(
    {
        username: {
            type: String,
            required: true,
            trim: true,
            minlength: 3,
            maxlength: 30,
            /**
             * SECURITY: the charset `ensureUniqueUsername` already generates,
             * enforced on every write path instead of just the signup one.
             * PUT /api/auth/me accepted any 3-30 character string, and usernames
             * are interpolated raw into profile hrefs and the canonical URL
             * (app/profile/[username]/page.tsx), so an unconstrained name could
             * carry whitespace or `/` `?` `#` to break routing, or homoglyphs
             * and bidi controls (U+202E) to impersonate another member.
             */
            match: [/^[a-zA-Z0-9_-]+$/, 'Username may only contain letters, numbers, underscores and hyphens'],
        },
        email: {
            type: String,
            required: true,
            trim: true,
            lowercase: true,
        },
        googleId: {
            type: String,
            sparse: true,
            unique: true,
            index: true,
        },
        displayName: {
            type: String,
            required: true,
            trim: true,
        },
        onboardingCompletedAt: {
            type: Date,
        },
        tokenVersion: {
            type: Number,
            default: 0,
            required: true,
        },
        dob: {
            type: Date,
        },
        bio: {
            type: String,
            maxlength: 500,
        },
        avatar: {
            type: String,
        },
        location: {
            type: String,
            maxlength: 100,
        },
        website: {
            type: String,
            maxlength: 200,
            // Rendered as a link on the profile, so only web URLs are stored.
            match: [/^https?:\/\/\S+$/i, 'Website must be an http(s) URL'],
        },
        role: {
            type: String,
            enum: ['reader', 'writer', 'moderator', 'admin'],
            default: 'reader',
        },
        visibility: {
            type: String,
            enum: ['public', 'staff-private', 'system'],
            default: 'public',
            index: true,
        },
        achievements: [
            {
                type: String,
            },
        ],
        mutedAuthors: [
            {
                type: Schema.Types.ObjectId,
                ref: 'User',
            },
        ],
        moderation: {
            status: {
                type: String,
                enum: ['active', 'muted', 'suspended', 'disabled', 'banned'],
                default: 'active',
            },
            loginBlocked: {
                type: Boolean,
                default: false,
            },
            disabledAt: {
                type: Date,
                default: null,
            },
            disabledReason: {
                type: String,
                default: null,
            },
            lastDisableActionId: {
                type: Schema.Types.ObjectId,
                default: null,
            },
            anonymizationPolicy: {
                type: String,
                enum: ['PERMANENT', 'REVERSIBLE'],
                default: 'REVERSIBLE',
            },
            restoredAt: {
                type: Date,
                default: null,
            },
        },
    },
    {
        timestamps: true,
    },
);

// Indexes for efficient querying
UserSchema.index({ username: 1 }, { unique: true });
UserSchema.index({ email: 1 }, { unique: true });
UserSchema.index({ 'moderation.status': 1 });

const User: Model<IUser> = mongoose.models.User || mongoose.model<IUser>('User', UserSchema);

export default User;

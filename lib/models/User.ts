import mongoose, { Schema, Document, Model } from 'mongoose';

export interface IUser extends Document {
    clerkUserId: string;
    username: string;
    email: string;
    password?: string;
    displayName: string;
    dob?: Date;
    bio?: string;
    avatar?: string;
    location?: string;
    website?: string;
    role: 'reader' | 'writer' | 'moderator' | 'admin';
    visibility?: 'public' | 'staff-private' | 'system';
    achievements: string[];
    moderation?: {
        status: 'active' | 'muted' | 'suspended' | 'disabled' | 'banned';
        loginBlocked: boolean;
        disabledAt?: Date | null;
        disabledReason?: string | null;
        lastDisableActionId?: mongoose.Types.ObjectId | null;
        anonymizationPolicy?: 'PERMANENT' | 'REVERSIBLE';
        restoredAt?: Date | null;
    };
    passwordChangedAt?: Date;
    createdAt: Date;
    updatedAt: Date;
}

const UserSchema = new Schema<IUser>(
    {
        clerkUserId: {
            type: String,
            required: true,
            unique: true,
            index: true,
        },
        username: {
            type: String,
            required: true,
            trim: true,
            minlength: 3,
            maxlength: 30,
        },
        email: {
            type: String,
            required: true,
            trim: true,
            lowercase: true,
        },
        password: {
            type: String,
            minlength: 8,
        },
        displayName: {
            type: String,
            required: true,
            trim: true,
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
        achievements: [{
            type: String,
        }],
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
        passwordChangedAt: {
            type: Date,
        },
    },
    {
        timestamps: true,
    }
);

// Indexes for efficient querying
UserSchema.index({ username: 1 }, { unique: true });
UserSchema.index({ email: 1 }, { unique: true });
UserSchema.index({ 'moderation.status': 1 });


// Don't return password in JSON responses
UserSchema.set('toJSON', {
    transform: function (doc, ret) {
        const obj = ret as any;
        delete obj.password;
        return obj;
    },
});

const User: Model<IUser> = mongoose.models.User || mongoose.model<IUser>('User', UserSchema);

export default User;

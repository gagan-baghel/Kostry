import mongoose, { Schema, Document, Model, Types } from 'mongoose';

export interface IUser extends Document {
    username: string;
    email: string;
    password: string;
    displayName: string;
    age?: number;
    bio?: string;
    avatar?: string;
    location?: string;
    website?: string;
    role: 'reader' | 'writer' | 'moderator' | 'admin';
    achievements: string[];
    followers: Types.ObjectId[];
    following: Types.ObjectId[];
    notifications: {
        type: 'follow';
        from: Types.ObjectId;
        read: boolean;
        createdAt: Date;
    }[];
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
        },
        email: {
            type: String,
            required: true,
            trim: true,
            lowercase: true,
        },
        password: {
            type: String,
            required: true,
            minlength: 8,
        },
        displayName: {
            type: String,
            required: true,
            trim: true,
        },
        age: {
            type: Number,
            min: 13,
            max: 120,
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
        achievements: [{
            type: String,
        }],
        followers: [{
            type: Schema.Types.ObjectId,
            ref: 'User',
        }],
        following: [{
            type: Schema.Types.ObjectId,
            ref: 'User',
        }],
        notifications: [{
            type: { type: String, enum: ['follow'], required: true },
            from: { type: Schema.Types.ObjectId, ref: 'User', required: true },
            read: { type: Boolean, default: false },
            createdAt: { type: Date, default: Date.now }
        }],
    },
    {
        timestamps: true,
    }
);

// Indexes for efficient querying
UserSchema.index({ username: 1 }, { unique: true });
UserSchema.index({ email: 1 }, { unique: true });

// PERFORMANCE: Indexes for social graph queries
UserSchema.index({ 'followers': 1 }); // For follower lookups
UserSchema.index({ 'following': 1 }); // For following feed queries
// Partial index for unread notifications (MongoDB 3.2+)
UserSchema.index({ 'notifications.read': 1 }, {
    partialFilterExpression: { 'notifications.read': false },
    sparse: true
});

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

import mongoose, { Schema, Document, Model } from 'mongoose';

export interface IUser extends Document {
    clerkUserId: string;
    username: string;
    email: string;
    password?: string;
    displayName: string;
    age?: number;
    bio?: string;
    avatar?: string;
    location?: string;
    website?: string;
    role: 'reader' | 'writer' | 'moderator' | 'admin';
    achievements: string[];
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

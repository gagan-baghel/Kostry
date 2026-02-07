import mongoose, { Schema, Document, Model } from 'mongoose';

interface SuggestedUserSnapshot {
    _id: mongoose.Types.ObjectId;
    username: string;
    displayName: string;
    avatar?: string;
}

export interface ISuggestedUserSet extends Document {
    user: mongoose.Types.ObjectId;
    users: SuggestedUserSnapshot[];
    expiresAt: Date;
    createdAt: Date;
    updatedAt: Date;
}

const SuggestedUserSchema = new Schema<ISuggestedUserSet>(
    {
        user: {
            type: Schema.Types.ObjectId,
            ref: 'User',
            required: true,
            unique: true,
            index: true,
        },
        users: [
            {
                _id: { type: Schema.Types.ObjectId, ref: 'User', required: true },
                username: { type: String, required: true },
                displayName: { type: String, required: true },
                avatar: { type: String },
            }
        ],
        expiresAt: {
            type: Date,
            required: true,
            index: true,
        },
    },
    { timestamps: true }
);

SuggestedUserSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });

const SuggestedUserSet: Model<ISuggestedUserSet> =
    mongoose.models.SuggestedUserSet || mongoose.model<ISuggestedUserSet>('SuggestedUserSet', SuggestedUserSchema);

export default SuggestedUserSet;

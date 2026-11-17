import mongoose, { Schema, Document, Model } from 'mongoose';

/**
 * One browser that agreed to receive pushes. Only the endpoint is kept: pushes
 * are sent without a payload (lib/push.ts), so there are no encryption keys to
 * store, and nothing readable sits here if the collection ever leaks.
 */
export interface IPushSubscription extends Document {
    user: mongoose.Types.ObjectId;
    endpoint: string;
    createdAt: Date;
    updatedAt: Date;
}

const PushSubscriptionSchema = new Schema<IPushSubscription>(
    {
        user: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
        // Unique: a browser has one subscription, and it follows whoever is signed in.
        endpoint: { type: String, required: true, unique: true, maxlength: 2048 },
    },
    { timestamps: true },
);

if (process.env.NODE_ENV === 'development' && mongoose.models.PushSubscription) {
    delete mongoose.models.PushSubscription;
}

const PushSubscription: Model<IPushSubscription> =
    mongoose.models.PushSubscription || mongoose.model<IPushSubscription>('PushSubscription', PushSubscriptionSchema);

export default PushSubscription;

import mongoose, { Schema } from 'mongoose';

const RateLimitSchema = new Schema(
    {
        key: { type: String, required: true, unique: true, index: true },
        count: { type: Number, required: true, default: 0 },
        resetAt: { type: Date, required: true },
        expiresAt: { type: Date, required: true, index: true },
    },
    { timestamps: true }
);

RateLimitSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });

const RateLimit = mongoose.models.RateLimit || mongoose.model('RateLimit', RateLimitSchema);

export default RateLimit;

import mongoose, { Schema } from 'mongoose';

const ReadDedupeSchema = new Schema(
    {
        key: { type: String, required: true, unique: true, index: true },
        expiresAt: { type: Date, required: true, index: true },
    },
    { timestamps: true }
);

ReadDedupeSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });

const ReadDedupe = mongoose.models.ReadDedupe || mongoose.model('ReadDedupe', ReadDedupeSchema);

export default ReadDedupe;

import mongoose, { Document, Model, Schema } from 'mongoose';

export type ReportState = 'open' | 'triage' | 'investigation' | 'actioned' | 'resolved';
export type ReportSeverity = 'low' | 'medium' | 'high' | 'critical';

export interface IReport extends Document {
    reporterUserId?: mongoose.Types.ObjectId | null;
    subjectType: 'user' | 'story' | 'chapter' | 'comment' | 'media';
    subjectId: mongoose.Types.ObjectId;
    reasonCode: string;
    details?: string;
    state: ReportState;
    severity: ReportSeverity;
    assigneeAdminId?: mongoose.Types.ObjectId | null;
    evidenceSnapshots: Array<{ type: string; url?: string; text?: string; capturedAt: Date }>;
    internalNotes: Array<{ by: mongoose.Types.ObjectId; note: string; createdAt: Date }>;
    slaDueAt?: Date | null;
    escalatedAt?: Date | null;
    correlationId: string;
}

const ReportSchema = new Schema<IReport>(
    {
        reporterUserId: { type: Schema.Types.ObjectId, ref: 'User', default: null, index: true },
        subjectType: {
            type: String,
            enum: ['user', 'story', 'chapter', 'comment', 'media'],
            required: true,
            index: true,
        },
        subjectId: { type: Schema.Types.ObjectId, required: true, index: true },
        reasonCode: { type: String, required: true, trim: true },
        details: { type: String, default: null },
        state: {
            type: String,
            enum: ['open', 'triage', 'investigation', 'actioned', 'resolved'],
            default: 'open',
            index: true,
        },
        severity: { type: String, enum: ['low', 'medium', 'high', 'critical'], default: 'low', index: true },
        assigneeAdminId: { type: Schema.Types.ObjectId, ref: 'User', default: null, index: true },
        evidenceSnapshots: [
            {
                type: { type: String, required: true },
                url: { type: String, default: null },
                text: { type: String, default: null },
                capturedAt: { type: Date, required: true, default: Date.now },
            },
        ],
        internalNotes: [
            {
                by: { type: Schema.Types.ObjectId, ref: 'User', required: true },
                note: { type: String, required: true },
                createdAt: { type: Date, required: true, default: Date.now },
            },
        ],
        slaDueAt: { type: Date, default: null, index: true },
        escalatedAt: { type: Date, default: null },
        correlationId: { type: String, required: true, index: true },
    },
    { timestamps: true, collection: 'reports' },
);

ReportSchema.index({ state: 1, severity: 1, createdAt: -1 });
ReportSchema.index({ reporterUserId: 1, createdAt: -1 });
ReportSchema.index({ subjectType: 1, subjectId: 1, createdAt: -1 });

const Report: Model<IReport> = mongoose.models.Report || mongoose.model<IReport>('Report', ReportSchema);
export default Report;

import mongoose, { Schema, Document, Model } from 'mongoose';

export interface INotification extends Document {
    user: mongoose.Types.ObjectId;
    type:
        | 'chapter_promoted'
        | 'chapter_archived'
        | 'chapter_unarchived'
        | 'chapter_deleted'
        | 'merge_request_accepted'
        | 'merge_request_rejected'
        | 'new_follower'
        | 'chapter_liked'
        | 'story_liked'
        | 'comment_reply'
        | 'new_comment'
        | 'merge_request_received'
        | 'new_branch'
        | 'new_story'
        | 'new_chapter';
    title: string;
    message: string;
    read: boolean;
    metadata?: {
        chapterId?: mongoose.Types.ObjectId;
        storyId?: mongoose.Types.ObjectId;
        promotedBy?: mongoose.Types.ObjectId;
        mergeRequestId?: mongoose.Types.ObjectId;
        fromUserId?: mongoose.Types.ObjectId;
    };
    createdAt: Date;
    updatedAt: Date;
}

const NotificationSchema = new Schema<INotification>(
    {
        user: {
            type: Schema.Types.ObjectId,
            ref: 'User',
            required: true,
            index: true,
        },
        type: {
            type: String,
            enum: [
                'chapter_promoted',
                'chapter_archived',
                'chapter_unarchived',
                'chapter_deleted',
                'merge_request_accepted',
                'merge_request_rejected',
                'new_follower',
                'chapter_liked',
                'story_liked',
                'comment_reply',
                'new_comment',
                'merge_request_received',
                'new_branch',
                'new_story',
                'new_chapter',
            ],
            required: true,
        },
        title: {
            type: String,
            required: true,
            maxlength: 200,
        },
        message: {
            type: String,
            required: true,
            maxlength: 1000,
        },
        read: {
            type: Boolean,
            default: false,
            index: true,
        },
        metadata: {
            chapterId: {
                type: Schema.Types.ObjectId,
                ref: 'Chapter',
            },
            storyId: {
                type: Schema.Types.ObjectId,
                ref: 'Story',
            },
            promotedBy: {
                type: Schema.Types.ObjectId,
                ref: 'User',
            },
            mergeRequestId: {
                type: Schema.Types.ObjectId,
                ref: 'MergeRequest',
            },
            fromUserId: {
                type: Schema.Types.ObjectId,
                ref: 'User',
            },
        },
    },
    {
        timestamps: true,
    },
);

// Compound indexes for efficient querying
NotificationSchema.index({ user: 1, read: 1, createdAt: -1 }); // User notification feed
// Retention: a notification is deleted 180 days after its last update. Marking
// read skips timestamps (app/api/notifications), so that is 180 days after creation.
// TTL on updatedAt (not createdAt) so it builds as a new index instead of
// conflicting with the existing createdAt_1, which can be dropped.
NotificationSchema.index({ updatedAt: 1 }, { expireAfterSeconds: 60 * 60 * 24 * 180 });
NotificationSchema.index({ user: 1, type: 1, createdAt: -1 }); // Filter by type

// Prevent overwrite err in dev mode
if (process.env.NODE_ENV === 'development' && mongoose.models.Notification) {
    delete mongoose.models.Notification;
}

const Notification: Model<INotification> =
    mongoose.models.Notification || mongoose.model<INotification>('Notification', NotificationSchema);

export default Notification;

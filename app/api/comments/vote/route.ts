import { NextRequest, NextResponse } from 'next/server';
import mongoose from 'mongoose';
import connectDB from '@/lib/mongodb';
import Comment from '@/lib/models/Comment';
import CommentVote from '@/lib/models/CommentVote';
import Story from '@/lib/models/Story';
import Chapter from '@/lib/models/Chapter';
import { getAuthUser } from '@/lib/middleware/auth';
import { isValidObjectId } from '@/lib/api/validation';
import { rateLimitGuard } from '@/lib/rate-limit';

function parseVoteValue(input: unknown): 1 | -1 | null {
    if (input === 1 || input === -1) return input;
    if (input === 'up' || input === 'UP') return 1;
    if (input === 'down' || input === 'DOWN') return -1;
    return null;
}

export async function POST(request: NextRequest) {
    try {
        // The only mutating endpoint in the app that had no limit: each call
        // writes a CommentVote and recounts the parent comment's score, so vote
        // flipping was an unbounded write loop. Matches likes' 60/min.
        const limited = await rateLimitGuard(
            request,
            { key: 'comments:vote', limit: 60, windowMs: 60_000 },
            'Too many votes. Please slow down.'
        );
        if (limited) return limited;

        await connectDB();

        const user = await getAuthUser(request);
        if (!user) {
            return NextResponse.json(
                { error: 'You must be logged in to vote.' },
                { status: 401 }
            );
        }

        const body = await request.json();
        const { commentId, value } = body || {};

        if (!commentId || !isValidObjectId(commentId)) {
            return NextResponse.json(
                { error: 'Comment ID is invalid.' },
                { status: 400 }
            );
        }

        const parsedValue = parseVoteValue(value);
        if (!parsedValue) {
            return NextResponse.json(
                { error: 'Vote value must be up or down.' },
                { status: 400 }
            );
        }

        const session = await mongoose.startSession();
        let nextVote: number | null = null;
        let nextLikes = 0;

        try {
            await session.startTransaction();

            const comment = await Comment.findById(commentId).session(session);
            if (!comment) {
                await session.abortTransaction();
                return NextResponse.json(
                    { error: 'Comment not found.' },
                    { status: 404 }
                );
            }

            if (comment.targetType === 'story') {
                const targetStory = await Story.findById(comment.targetId).select('author status').session(session);
                const canViewStory = !!targetStory && (
                    targetStory.status === 'published' ||
                    targetStory.author.toString() === user._id.toString()
                );
                if (!canViewStory) {
                    await session.abortTransaction();
                    return NextResponse.json(
                        { error: 'Comment not found.' },
                        { status: 404 }
                    );
                }
            } else if (comment.targetType === 'chapter') {
                const targetChapter = await Chapter.findById(comment.targetId).select('author story isArchived').session(session);
                if (!targetChapter || targetChapter.isArchived) {
                    await session.abortTransaction();
                    return NextResponse.json(
                        { error: 'Comment not found.' },
                        { status: 404 }
                    );
                }
                const parentStory = await Story.findById(targetChapter.story).select('author status').session(session);
                const canViewChapter = !!parentStory && (
                    parentStory.status === 'published' ||
                    parentStory.author.toString() === user._id.toString() ||
                    targetChapter.author.toString() === user._id.toString()
                );
                if (!canViewChapter) {
                    await session.abortTransaction();
                    return NextResponse.json(
                        { error: 'Comment not found.' },
                        { status: 404 }
                    );
                }
            }

            const existing = await CommentVote.findOne({
                user: user._id,
                comment: comment._id,
            }).session(session);

            if (!existing) {
                await CommentVote.create([{
                    user: user._id,
                    comment: comment._id,
                    value: parsedValue,
                }], { session });
                comment.likes += parsedValue;
                nextVote = parsedValue;
            } else if (existing.value === parsedValue) {
                await CommentVote.deleteOne({ _id: existing._id }).session(session);
                comment.likes -= parsedValue;
                nextVote = null;
            } else {
                const previousValue = existing.value;
                existing.value = parsedValue;
                await existing.save({ session });
                comment.likes += parsedValue - previousValue;
                nextVote = parsedValue;
            }

            nextLikes = comment.likes;
            await comment.save({ session });

            await session.commitTransaction();
        } catch (error) {
            await session.abortTransaction();
            throw error;
        } finally {
            await session.endSession();
        }

        return NextResponse.json({
            likes: nextLikes,
            userVote: nextVote ?? 0,
        });
    } catch (error: any) {
        console.error('Comment vote error:', error);
        return NextResponse.json(
            { error: 'Failed to update vote. Please try again.' },
            { status: 500 }
        );
    }
}

// File: app/api/bookmarks/route.ts
// Purpose: Handles creating, deleting, and fetching user bookmarks for chapters or stories.
// Working: Provides POST to toggle bookmark, DELETE to remove, and GET to list all bookmarks for the authenticated user.
// Used by: Frontend components that display bookmark status and list user's saved items.

import { NextRequest, NextResponse } from 'next/server';
import connectDB from '@/lib/mongodb';
import Bookmark from '@/lib/models/Bookmark';
import { getAuthUser } from '@/lib/middleware/auth';
import { EngagementService } from '@/lib/services/EngagementService';
import { handleApiError } from '@/lib/api/handle-api-error';
import { checkRateLimit } from '@/lib/rate-limit';
import { sanitizePublicAuthor } from '@/lib/utils/anonymization';

export async function POST(request: NextRequest) {
    try {
        const rate = await checkRateLimit(request, {
            key: 'bookmarks:toggle',
            limit: 60,
            windowMs: 60_000,
        });
        if (!rate.allowed) {
            const retryAfter = Math.max(1, Math.ceil((rate.resetAt - Date.now()) / 1000));
            return NextResponse.json(
                { error: 'Too many bookmark requests. Please slow down.' },
                { status: 429, headers: { 'Retry-After': String(retryAfter) } }
            );
        }

        await connectDB();

        const user = await getAuthUser(request);
        if (!user) {
            return NextResponse.json(
                { error: 'Authentication required' },
                { status: 401 }
            );
        }

        const body = await request.json();
        const { chapterId, storyId } = body;

        if (!chapterId && !storyId) {
            return NextResponse.json(
                { error: 'Chapter ID or Story ID is required' },
                { status: 400 }
            );
        }

        const targetType: 'chapter' | 'story' = chapterId ? 'chapter' : 'story';
        const targetLabel = targetType === 'chapter' ? 'Chapter' : 'Story';
        const targetId = chapterId || storyId;
        if (!targetId) {
            return NextResponse.json(
                { error: 'Chapter ID or Story ID is required' },
                { status: 400 }
            );
        }

        if (targetType === 'chapter') {
            const chapter = await EngagementService.ensureChapterExists(targetId, user._id.toString());
            if (!chapter) {
                return NextResponse.json(
                    { error: 'Chapter not found' },
                    { status: 404 }
                );
            }
        } else {
            const story = await EngagementService.ensureStoryExists(targetId, user._id.toString());
            if (!story) {
                return NextResponse.json(
                    { error: 'Story not found' },
                    { status: 404 }
                );
            }
        }

        // Check if already bookmarked
        const existingBookmark = await Bookmark.findOne({
            user: user._id,
            targetType,
            target: targetId,
        });

        if (existingBookmark) {
            // If already bookmarked, remove it (toggle behavior)
            await Bookmark.findByIdAndDelete(existingBookmark._id);
            return NextResponse.json({
                message: 'Bookmark removed successfully',
                bookmarked: false,
            });
        }

        // Create bookmark
        await Bookmark.create({
            user: user._id,
            targetType,
            target: targetId,
        });



        return NextResponse.json({
            message: `${targetLabel} bookmarked successfully`,
            bookmarked: true,
        });
    } catch (error: any) {
        console.error('Bookmark error:', error);
        return handleApiError(error, 'Failed to bookmark content');
    }
}

export async function DELETE(request: NextRequest) {
    try {
        const rate = await checkRateLimit(request, {
            key: 'bookmarks:toggle',
            limit: 60,
            windowMs: 60_000,
        });
        if (!rate.allowed) {
            const retryAfter = Math.max(1, Math.ceil((rate.resetAt - Date.now()) / 1000));
            return NextResponse.json(
                { error: 'Too many bookmark requests. Please slow down.' },
                { status: 429, headers: { 'Retry-After': String(retryAfter) } }
            );
        }

        await connectDB();

        const user = await getAuthUser(request);
        if (!user) {
            return NextResponse.json(
                { error: 'Authentication required' },
                { status: 401 }
            );
        }

        const { searchParams } = new URL(request.url);
        const chapterId = searchParams.get('chapterId');
        const storyId = searchParams.get('storyId');

        if (!chapterId && !storyId) {
            return NextResponse.json(
                { error: 'Chapter ID or Story ID is required' },
                { status: 400 }
            );
        }

        const targetType: 'chapter' | 'story' = chapterId ? 'chapter' : 'story';
        const targetId = chapterId || storyId;
        if (!targetId) {
            return NextResponse.json(
                { error: 'Chapter ID or Story ID is required' },
                { status: 400 }
            );
        }

        if (targetType === 'chapter') {
            const chapter = await EngagementService.ensureChapterExists(targetId, user._id.toString());
            if (!chapter) {
                return NextResponse.json(
                    { error: 'Chapter not found' },
                    { status: 404 }
                );
            }
        } else {
            const story = await EngagementService.ensureStoryExists(targetId, user._id.toString());
            if (!story) {
                return NextResponse.json(
                    { error: 'Story not found' },
                    { status: 404 }
                );
            }
        }

        // Find and delete bookmark
        const bookmark = await Bookmark.findOneAndDelete({
            user: user._id,
            targetType,
            target: targetId,
        });

        if (!bookmark) {
            return NextResponse.json(
                { error: 'Bookmark not found' },
                { status: 404 }
            );
        }

        return NextResponse.json({
            message: 'Bookmark removed successfully',
        });
    } catch (error: any) {
        console.error('Remove bookmark error:', error);
        return handleApiError(error, 'Failed to remove bookmark');
    }
}

export async function GET(request: NextRequest) {
    try {
        await connectDB();

        const user = await getAuthUser(request);
        if (!user) {
            return NextResponse.json(
                { error: 'Authentication required' },
                { status: 401 }
            );
        }

        const { searchParams } = new URL(request.url);
        // Allow case-insensitive type param, but we mostly care about fetching all
        const typeParam = searchParams.get('type');
        const parsedLimit = parseInt(searchParams.get('limit') || '20', 10);
        const limit = Number.isFinite(parsedLimit) ? Math.min(Math.max(parsedLimit, 1), 50) : 20;
        const cursor = searchParams.get('cursor');

        const query: any = { user: user._id };
        if (typeParam) {
            const normalizedType = typeParam.trim().toLowerCase();
            if (!['story', 'chapter'].includes(normalizedType)) {
                return NextResponse.json(
                    { error: 'type must be "story" or "chapter"' },
                    { status: 400 }
                );
            }
            query.targetType = normalizedType;
        }

        const parseCursor = (raw: string | null) => {
            if (!raw) return null;
            try {
                const decoded = Buffer.from(raw, 'base64url').toString('utf8');
                return JSON.parse(decoded) as { createdAt: string; _id: string };
            } catch {
                return null;
            }
        };

        const cursorData = parseCursor(cursor);
        if (cursorData?.createdAt) {
            const cursorDate = new Date(cursorData.createdAt);
            query.$or = [
                { createdAt: { $lt: cursorDate } },
                { createdAt: cursorDate, _id: { $lt: cursorData._id } },
            ];
        }

        // 1. Fetch raw bookmarks (without populate, to avoid refPath errors)
        const rawBookmarks = await Bookmark.find(query)
            .sort({ createdAt: -1, _id: -1 })
            .limit(limit)
            .lean();


        // 2. Separate IDs by type
        const storyIds = rawBookmarks
            .filter(b => b.targetType === 'story')
            .map(b => b.target);
        const chapterIds = rawBookmarks
            .filter(b => b.targetType === 'chapter')
            .map(b => b.target);



        // 3. Manually fetch targets
        const Story = (await import('@/lib/models/Story')).default;
        const Chapter = (await import('@/lib/models/Chapter')).default;

        const [stories, chapters] = await Promise.all([
            Story.find({ _id: { $in: storyIds } })
                .select('title slug description genre tags stats createdAt author status')
                .populate('author', 'username displayName avatar clerkUserId moderation role visibility')
                .lean(),
            Chapter.find({ _id: { $in: chapterIds } })
                .select('title slug chapterNumber author story stats createdAt isArchived anonymization')
                .populate('author', 'username displayName avatar clerkUserId moderation role visibility')
                .populate('story', 'title slug author status')
                .lean(),
        ]);



        // 4. Create lookup maps
        const storyMap = new Map(stories.map(s => [s._id.toString(), s]));
        const chapterMap = new Map(chapters.map(c => [c._id.toString(), c]));

        const Like = (await import('@/lib/models/Like')).default;
        const userLikes = await Like.find({
            user: user._id,
            $or: [
                { targetType: 'story', target: { $in: storyIds } },
                { targetType: 'chapter', target: { $in: chapterIds } },
            ],
        }).select('target targetType').lean();

        const likedStories = new Set(
            userLikes
                .filter((l: any) => l.targetType === 'story')
                .map((l: any) => l.target.toString())
        );
        const likedChapters = new Set(
            userLikes
                .filter((l: any) => l.targetType === 'chapter')
                .map((l: any) => l.target.toString())
        );

        // 5. Attach targets to bookmarks and normalize data
        const userId = user._id.toString();
        const bookmarks = rawBookmarks.map(b => {
            const type = b.targetType;
            let target: any = null;
            const targetIdStr = b.target.toString();

            if (type === 'story') {
                const s: any = storyMap.get(targetIdStr);
                const storyAuthorId = s?.author?._id?.toString?.() || s?.author?.toString?.();
                const canViewStory = s && (s.status === 'published' || storyAuthorId === userId);
                if (canViewStory && s.slug) {
                    target = {
                        ...s,
                        author: sanitizePublicAuthor(s.author),
                        stats: {
                            totalLikes: s.stats?.totalLikes ?? 0,
                            totalReads: s.stats?.totalReads ?? 0,
                            totalBranches: s.stats?.totalBranches ?? 0,
                            totalChapters: s.stats?.totalChapters ?? 0,
                        },
                        type: 'story',
                        isLiked: likedStories.has(targetIdStr),
                        isBookmarked: true,
                    };
                }
            } else if (type === 'chapter') {
                const c: any = chapterMap.get(targetIdStr);
                const storyAuthorId = c?.story?.author?._id?.toString?.() || c?.story?.author?.toString?.();
                const chapterAuthorId = c?.author?._id?.toString?.() || c?.author?.toString?.();
                const canViewChapter = c && (
                    c.story?.status === 'published' ||
                    storyAuthorId === userId ||
                    chapterAuthorId === userId
                );
                if (c?.isArchived || !canViewChapter) {
                    return null;
                }
                // Ensure chapter has a slug AND its story is populated and has a slug
                if (c && c.slug && c.story && typeof c.story === 'object' && c.story.slug) {
                    target = {
                        _id: c._id,
                        title: c.title,
                        slug: `${c.story.slug}/chapters/${c.slug}`,
                        description: `Chapter ${c.chapterNumber} of ${c.story.title || 'Unknown Story'}.`,
                        genre: 'Chapter',
                        author: sanitizePublicAuthor(c.author, c.anonymization),
                        stats: {
                            totalLikes: c.stats?.likes || 0,
                            totalReads: c.stats?.reads || 0,
                            totalBranches: c.stats?.continuations || 0,
                            totalChapters: 0
                        },
                        createdAt: c.createdAt,
                        type: 'chapter',
                        isLiked: likedChapters.has(targetIdStr),
                        isBookmarked: true,
                    };
                }
            }

            return {
                ...b,
                _id: b._id.toString(),
                target,
                targetType: type,
                isBroken: !target
            };
        }).filter(b => b !== null && b.target !== null) as any[];

        const nextCursor = rawBookmarks.length > 0
            ? Buffer.from(JSON.stringify({
                createdAt: (rawBookmarks[rawBookmarks.length - 1] as any).createdAt?.toISOString?.() || (rawBookmarks[rawBookmarks.length - 1] as any).createdAt,
                _id: (rawBookmarks[rawBookmarks.length - 1] as any)._id.toString()
            })).toString('base64url')
            : null;

        return NextResponse.json({ bookmarks, pagination: { nextCursor } }, {
            headers: {
                'Cache-Control': 'private, no-store',
                'Vary': 'Cookie',
            }
        });
    } catch (error: any) {
        console.error('Get bookmarks error:', error);
        return NextResponse.json(
            { error: 'Failed to get bookmarks' },
            { status: 500 }
        );
    }
}

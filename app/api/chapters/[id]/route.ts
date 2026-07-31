// File: app/api/chapters/[id]/route.ts
// Purpose: Retrieves a specific chapter and its child chapters, including like status.
// Working: Finds the chapter by ID or slug, populates author and related data, fetches child chapters, and checks if the current user liked it.
// Used by: Frontend chapter view page to display chapter details and navigation.

import { NextRequest, NextResponse } from 'next/server';
import connectDB from '@/lib/mongodb';
import Chapter from '@/lib/models/Chapter';
import Story from '@/lib/models/Story';
import { getAuthUser } from '@/lib/middleware/auth';
import { canViewArchivedChapter, hasArchivedAncestor } from '@/lib/utils/archive';
import { sanitizePublicAuthor } from '@/lib/utils/anonymization';
import { rateLimitGuard } from '@/lib/rate-limit';

export async function GET(
    request: NextRequest,
    context: { params: Promise<{ id: string }> }
) {
    try {
        const limited = await rateLimitGuard(
            request,
            { key: 'chapters:read', limit: 120, windowMs: 60_000 },
            'Too many requests. Please slow down.'
        );
        if (limited) return limited;

        await connectDB();
        // Ensure Story model is registered before populate('story').
        void Story;
        const params = await context.params;
        const { isValidObjectId } = await import('mongoose');
        const user = await getAuthUser(request);
        const { searchParams } = new URL(request.url);
        const storyParam = searchParams.get('story');

        let storyScopeId: string | null = null;
        if (storyParam) {
            if (isValidObjectId(storyParam)) {
                storyScopeId = storyParam;
            } else {
                const storyBySlug = await Story.findOne({ slug: storyParam }).select('_id').lean();
                if (!storyBySlug) {
                    return NextResponse.json(
                        { error: 'Story not found' },
                        { status: 404 }
                    );
                }
                storyScopeId = storyBySlug._id.toString();
            }
        }

        let query: any;
        if (isValidObjectId(params.id)) {
            query = storyScopeId ? { _id: params.id, story: storyScopeId } : { _id: params.id };
        } else if (storyScopeId) {
            query = { slug: params.id, story: storyScopeId };
        } else {
            const candidates = await Chapter.find({ slug: params.id }).select('_id').limit(2).lean();
            if (candidates.length === 0) {
                return NextResponse.json(
                    { error: 'Chapter not found' },
                    { status: 404 }
                );
            }
            if (candidates.length > 1) {
                return NextResponse.json(
                    { error: 'Chapter slug is ambiguous. Provide story in query.' },
                    { status: 400 }
                );
            }
            query = { _id: candidates[0]._id };
        }

        const chapter = await Chapter.findOne(query)
            .select('story author branchOwner parentChapter title slug content chapterNumber baseChapterNumber branchType stats createdAt isArchived anonymization')
            .populate('author', 'username displayName avatar moderation role visibility')
            .populate('branchOwner', 'username displayName avatar moderation role visibility')
            .populate('parentChapter', 'title slug _id chapterNumber')
            .populate({
                path: 'story',
                select: 'title slug author status',
                populate: { path: 'author', select: '_id username displayName avatar moderation role visibility' }
            })
            .lean();

        if (!chapter) {
            return NextResponse.json(
                { error: 'Chapter not found' },
                { status: 404 }
            );
        }

        if (!chapter.isArchived) {
            const hasArchivedParent = await hasArchivedAncestor(chapter._id as any);
            if (hasArchivedParent) {
                return NextResponse.json(
                    { error: 'Chapter not found' },
                    { status: 404 }
                );
            }
        }

        const chapterAny = chapter as any;
        chapterAny.author = sanitizePublicAuthor(chapterAny.author, chapterAny.anonymization);
        chapterAny.branchOwner = sanitizePublicAuthor(chapterAny.branchOwner);
        if (chapterAny.story?.author) {
            chapterAny.story.author = sanitizePublicAuthor(chapterAny.story.author);
        }
        const viewerId = user?._id?.toString() || null;
        const chapterAuthorId = chapterAny.author?._id?.toString() || '';
        const storyAuthorId = chapterAny.story?.author?._id?.toString() || null;
        if (chapterAny.story?.status !== 'published') {
            const canViewHiddenStory = !!viewerId && (viewerId === storyAuthorId || viewerId === chapterAuthorId);
            if (!canViewHiddenStory) {
                return NextResponse.json(
                    { error: 'Chapter not found' },
                    { status: 404 }
                );
            }
        }

        if (chapter.isArchived) {
            const canView = canViewArchivedChapter({
                chapterAuthorId,
                storyAuthorId,
                branchType: chapter.branchType,
                viewerId,
            });
            if (!canView) {
                return NextResponse.json(
                    { error: 'Chapter not found' },
                    { status: 404 }
                );
            }
        }

        if (chapter.branchType === 'pending') {
            if (!user) {
                return NextResponse.json(
                    { error: 'Chapter not found' },
                    { status: 404 }
                );
            }
            const userId = user._id.toString();
            const authorId = chapterAny.author?._id?.toString();
            const storyAuthorId = chapterAny.story?.author?._id?.toString();
            if (userId !== authorId && userId !== storyAuthorId) {
                return NextResponse.json(
                    { error: 'Chapter not found' },
                    { status: 404 }
                );
            }
        }

        const hasChildren = await Chapter.countDocuments({
            parentChapter: chapter._id,
        });
        (chapter as any).hasChildren = hasChildren > 0;

        // Get children chapters (exclude pending)
        const children = await Chapter.find({
            parentChapter: chapter._id,
            branchType: { $in: ['canonical', 'fanfiction'] }
        })
            .select('title slug chapterNumber branchType author createdAt isArchived anonymization')
            .populate('author', 'username displayName avatar moderation role visibility')
            .sort({ branchType: 1, branchId: 1 })
            .lean();

        const filteredChildren = children.filter((child: any) => {
            if (!child.isArchived) return true;
            return canViewArchivedChapter({
                chapterAuthorId: child.author?._id?.toString() || '',
                storyAuthorId,
                branchType: child.branchType,
                viewerId,
            });
        }).map((child: any) => ({
            ...child,
            author: sanitizePublicAuthor(child.author, child.anonymization),
        }));

        const headers = user
            ? {
                'Cache-Control': 'private, no-store',
                'Vary': 'Cookie',
            }
            : {
                'Cache-Control': 'public, s-maxage=60, stale-while-revalidate=300',
                'Vary': 'Cookie',
            };

        return NextResponse.json({
            chapter,
            children: filteredChildren,
        }, { headers });
    } catch (error: any) {
        console.error('Get chapter error:', error);
        return NextResponse.json(
            { error: 'Failed to fetch chapter' },
            { status: 500 }
        );
    }
}

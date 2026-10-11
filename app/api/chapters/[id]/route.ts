import { readJsonObject } from '@/lib/api/read-json';
// File: app/api/chapters/[id]/route.ts
// Purpose: Retrieves a specific chapter and its child chapters, including like status.
// Working: Finds the chapter by ID or slug, populates author and related data, fetches child chapters, and checks if the current user liked it.
// Used by: Frontend chapter view page to display chapter details and navigation.
//          PUT lets a chapter's author edit its title and text (the edit page).

import { NextRequest, NextResponse } from 'next/server';
import connectDB from '@/lib/mongodb';
import Chapter from '@/lib/models/Chapter';
import Story from '@/lib/models/Story';
import { getAuthUser } from '@/lib/middleware/auth';
import { canViewArchivedChapter, hasArchivedAncestor } from '@/lib/utils/archive';
import { sanitizePublicAuthor } from '@/lib/utils/anonymization';
import { rateLimitGuard } from '@/lib/rate-limit';
import { resolveChapterFilter } from '@/lib/api/chapter-lookup';
import { handleApiError } from '@/lib/api/handle-api-error';
import { validateStringField } from '@/lib/api/validation';
import { normalizeUnicode } from '@/lib/utils/unicode';
import { normalizeTitle } from '@/lib/utils/normalize-title';
import { revalidateChapter } from '@/lib/cache-tags';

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

        const query = await resolveChapterFilter(params.id, { storyId: storyScopeId });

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

        (chapter as any).hasChildren = !!(await Chapter.exists({
            parentChapter: chapter._id,
            branchType: { $in: ['canonical', 'fanfiction'] },
        }));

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
                'Cache-Control': 'private, no-store',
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

/**
 * Edit a chapter's title and text. Only the chapter's own author may, whoever
 * owns the story. The slug is kept even when the title changes, as with
 * stories: it is the public URL, and changing it would break shared links.
 */
export async function PUT(
    request: NextRequest,
    context: { params: Promise<{ id: string }> }
) {
    try {
        const limited = await rateLimitGuard(
            request,
            { key: 'chapters:update', limit: 20, windowMs: 60_000 },
            'Too many edits. Please slow down.'
        );
        if (limited) return limited;

        await connectDB();

        const user = await getAuthUser(request);
        if (!user) {
            return NextResponse.json({ error: 'Authentication required' }, { status: 401 });
        }

        const body = await readJsonObject(request);
        const titleCheck = validateStringField(
            typeof body?.title === 'string' ? normalizeUnicode(body.title) : body?.title,
            { field: 'Title', max: 200 }
        );
        if (!titleCheck.ok) {
            return NextResponse.json({ error: titleCheck.error }, { status: 400 });
        }
        const contentCheck = validateStringField(
            typeof body?.content === 'string' ? normalizeUnicode(body.content) : body?.content,
            { field: 'Content', max: 20000 }
        );
        if (!contentCheck.ok) {
            return NextResponse.json({ error: contentCheck.error }, { status: 400 });
        }

        // An invalid id throws a CastError here, which handleApiError maps to 400.
        const chapter = await Chapter.findById((await context.params).id);
        if (!chapter) {
            return NextResponse.json({ error: 'Chapter not found' }, { status: 404 });
        }
        if (chapter.author.toString() !== user._id.toString()) {
            return NextResponse.json({ error: 'Only the author can edit this chapter' }, { status: 403 });
        }

        // Same rule as creation: sibling chapters need distinct titles.
        const titleNormalized = normalizeTitle(titleCheck.value);
        if (titleNormalized !== chapter.titleNormalized) {
            const clash = await Chapter.exists({
                _id: { $ne: chapter._id },
                story: chapter.story,
                parentChapter: chapter.parentChapter,
                titleNormalized,
            });
            if (clash) {
                return NextResponse.json(
                    { error: 'A chapter with this title already exists under the same parent' },
                    { status: 409 }
                );
            }
        }

        chapter.title = titleCheck.value;
        chapter.titleNormalized = titleNormalized;
        chapter.content = contentCheck.value;
        await chapter.save();

        const story = await Story.findById(chapter.story).select('slug').lean();
        revalidateChapter({
            storyId: chapter.story.toString(),
            storySlug: story?.slug,
            chapterSlug: chapter.slug,
        });

        return NextResponse.json({
            chapter: { _id: chapter._id, title: chapter.title, slug: chapter.slug, content: chapter.content },
        });
    } catch (error: any) {
        console.error('Update chapter error:', error);
        return handleApiError(error, 'Failed to update chapter');
    }
}

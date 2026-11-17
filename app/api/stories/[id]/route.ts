// File: app/api/stories/[id]/route.ts
// Purpose: GET returns a story (by id or slug) and its first chapter; PUT edits its details or status; DELETE deletes it, or archives it once it has more than one chapter.
// Working: Drafts and archived stories are visible to their author only; PUT and DELETE are author-only.
// Used by: The contribute page (GET), the story owner menu (PUT/DELETE) and Restore on the author's profile (PUT). The public story page reads StoryQueryService directly.

import { NextRequest, NextResponse } from 'next/server';
import connectDB from '@/lib/mongodb';
import { revalidateStory } from '@/lib/cache-tags';
import { getAuthUser, requireAuthUser } from '@/lib/middleware/auth';
import { handleApiError } from '@/lib/api/handle-api-error';
import { readJsonObject } from '@/lib/api/read-json';
import { rateLimitGuard } from '@/lib/rate-limit';
import { parseOrThrow, storyUpdateSchema } from '@/lib/api/schemas';
import { normalizeUnicode } from '@/lib/utils/unicode';
import { deleteOrArchiveStory, getStoryForViewer, updateStory } from '@/lib/services/StoryService';

type Context = { params: Promise<{ id: string }> };

export async function GET(request: NextRequest, context: Context) {
    try {
        await connectDB();
        const { id } = await context.params;
        const result = await getStoryForViewer(id, await getAuthUser(request));
        if (!result) {
            return NextResponse.json({ error: 'Story not found' }, { status: 404 });
        }
        return NextResponse.json(result, { headers: { 'Cache-Control': 'private, no-store', Vary: 'Cookie' } });
    } catch (error) {
        return handleApiError(error, 'Failed to fetch story');
    }
}

export async function PUT(request: NextRequest, context: Context) {
    try {
        const limited = await rateLimitGuard(
            request,
            { key: 'stories:update', limit: 20, windowMs: 60_000 },
            'Too many story updates. Please slow down.',
        );
        if (limited) return limited;

        await connectDB();
        const { id } = await context.params;
        const user = await requireAuthUser(request);

        const body = await readJsonObject(request);
        const update = parseOrThrow(storyUpdateSchema, {
            ...body,
            title: typeof body.title === 'string' ? normalizeUnicode(body.title) : body.title,
            description: typeof body.description === 'string' ? normalizeUnicode(body.description) : body.description,
        });

        const story = await updateStory(id, user, update);
        revalidateStory({ storyId: id, storySlug: story?.slug });
        return NextResponse.json({ story });
    } catch (error) {
        return handleApiError(error, 'Failed to update story');
    }
}

export async function DELETE(request: NextRequest, context: Context) {
    try {
        const limited = await rateLimitGuard(
            request,
            { key: 'stories:delete', limit: 10, windowMs: 60_000 },
            'Too many delete requests. Please slow down.',
        );
        if (limited) return limited;

        await connectDB();
        const { id } = await context.params;
        const user = await requireAuthUser(request);

        const outcome = await deleteOrArchiveStory(id, user);
        // Deletion and archival both remove the story from every public
        // surface — story page, branch map, genre hub, sitemap and feed.
        revalidateStory({ storyId: id, storySlug: outcome.slug });
        return NextResponse.json(outcome.body);
    } catch (error) {
        return handleApiError(error, 'Failed to delete story');
    }
}

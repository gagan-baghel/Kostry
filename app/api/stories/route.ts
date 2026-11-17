// File: app/api/stories/route.ts
// Purpose: GET lists published stories (search, genre, author, following, sort, cursor pagination) with the viewer's like/bookmark flags; POST creates a story with its first chapter.
// Working: When `author` is the signed-in user, their drafts and archived stories are included so they can restore them. Everyone else only ever sees published stories.
// Used by: StoryList (home, explore and genre feeds), the profile page and the create page.

import { NextRequest, NextResponse } from 'next/server';
import connectDB from '@/lib/mongodb';
import { getAuthUser } from '@/lib/middleware/auth';
import { handleApiError } from '@/lib/api/handle-api-error';
import { readJsonObject } from '@/lib/api/read-json';
import { clampInt } from '@/lib/api/paginate';
import { storyCreateSchema } from '@/lib/api/schemas';
import { revalidateStory } from '@/lib/cache-tags';
import { normalizeUnicode } from '@/lib/utils/unicode';
import { rateLimitGuard } from '@/lib/rate-limit';
import { notifyFollowers } from '@/lib/api/notify';
import { createStory, getStoryWithAuthor, listStories } from '@/lib/services/StoryService';

const MAX_PAGE = 1000;
const MAX_LIMIT = 50;
const DEFAULT_LIMIT = 20;

export async function GET(request: NextRequest) {
    try {
        const limited = await rateLimitGuard(
            request,
            { key: 'stories:list', limit: 120, windowMs: 60_000 },
            'Too many requests. Please slow down.'
        );
        if (limited) return limited;

        await connectDB();
        const { searchParams } = new URL(request.url);
        const viewer = await getAuthUser(request);

        const result = await listStories({
            page: clampInt(searchParams.get('page'), 1, MAX_PAGE, 1),
            limit: clampInt(searchParams.get('limit'), 1, MAX_LIMIT, DEFAULT_LIMIT),
            cursor: searchParams.get('cursor'),
            genre: searchParams.get('genre'),
            author: searchParams.get('author'),
            search: searchParams.get('search'),
            sort: searchParams.get('sort'),
        }, viewer);

        return NextResponse.json(result, { headers: { 'Cache-Control': 'private, no-store', Vary: 'Cookie' } });
    } catch (error) {
        return handleApiError(error, 'Failed to fetch stories');
    }
}

const normalizeText = (value: unknown) => (typeof value === 'string' ? normalizeUnicode(value) : value);

export async function POST(request: NextRequest) {
    try {
        const limited = await rateLimitGuard(
            request,
            { key: 'stories:create', limit: 10, windowMs: 60_000 },
            'Too many story submissions. Please slow down.'
        );
        if (limited) return limited;

        await connectDB();
        const user = await getAuthUser(request);
        if (!user) {
            return NextResponse.json({ error: 'Authentication required' }, { status: 401 });
        }

        const body = await readJsonObject(request);
        const validation = storyCreateSchema.safeParse({
            title: normalizeText(body?.title),
            description: normalizeText(body?.description),
            chapterTitle: normalizeText(body?.chapterTitle),
            chapterContent: normalizeText(body?.chapterContent),
            genre: body?.genre,
            coverImage: body?.coverImage,
            tags: body?.tags,
        });
        if (!validation.success) {
            return NextResponse.json(
                { error: validation.error.issues[0]?.message || 'Invalid request body' },
                { status: 400 }
            );
        }

        const storyId = await createStory(validation.data, user);
        const story = await getStoryWithAuthor(storyId);

        // A new published story changes the genre hubs, the sitemap and the
        // feed, all of which are cached under the catalog tag.
        revalidateStory({ storyId: String(storyId), storySlug: story?.slug });

        await notifyFollowers(user, {
            type: 'new_story',
            message: `published a new story, "${validation.data.title}".`,
            metadata: { storyId },
        });

        return NextResponse.json({ story }, { status: 201 });
    } catch (error) {
        return handleApiError(error, 'Failed to create story');
    }
}

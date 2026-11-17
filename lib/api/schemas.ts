import { z } from 'zod';
import { Types } from 'mongoose';
import { HttpError } from '@/lib/api/transaction';

export const API_LIMITS = {
    story: {
        titleMax: 200,
        descriptionMax: 2000,
        genreMax: 50,
        chapterTitleMax: 200,
        chapterContentMax: 20000,
        tagsMaxItems: 20,
        tagMaxLen: 30,
        coverImageMax: 2048,
    },
} as const;

const requiredTrimmedString = (field: string, max: number) =>
    z.string()
        .trim()
        .min(1, `${field} is required`)
        .max(max, `${field} is too long (max ${max} characters)`);

const optionalTrimmedString = (field: string, max: number) =>
    z.string()
        .trim()
        .max(max, `${field} is too long (max ${max} characters)`)
        .optional();

export const storyCreateSchema = z.object({
    title: requiredTrimmedString('Title', API_LIMITS.story.titleMax),
    description: requiredTrimmedString('Description', API_LIMITS.story.descriptionMax),
    chapterTitle: requiredTrimmedString('Chapter title', API_LIMITS.story.chapterTitleMax),
    chapterContent: requiredTrimmedString('Chapter content', API_LIMITS.story.chapterContentMax),
    genre: optionalTrimmedString('Genre', API_LIMITS.story.genreMax),
    coverImage: z.string()
        .trim()
        .max(API_LIMITS.story.coverImageMax, `Cover image is too long (max ${API_LIMITS.story.coverImageMax} characters)`)
        .refine(
            (val) => {
                try {
                    const url = new URL(val);
                    return url.protocol === 'https:' || url.protocol === 'http:';
                } catch {
                    return false;
                }
            },
            { message: 'Cover image must be a valid http/https URL' }
        )
        .optional(),
    tags: z.array(
        z.string()
            .trim()
            .max(API_LIMITS.story.tagMaxLen, `Tags item is too long (max ${API_LIMITS.story.tagMaxLen} characters)`)
    )
        .max(API_LIMITS.story.tagsMaxItems, `Tags has too many items (max ${API_LIMITS.story.tagsMaxItems})`)
        .optional()
        .transform((items) => items?.map(item => item.trim()).filter(Boolean)),
});

/**
 * Editing a story: any subset of its metadata. Same limits as creation, so an
 * edit cannot store what creation would refuse. An empty coverImage clears it.
 */
export const storyUpdateSchema = storyCreateSchema
    .pick({ title: true, description: true, genre: true, coverImage: true, tags: true })
    .partial()
    .extend({
        coverImage: z.union([storyCreateSchema.shape.coverImage, z.literal('')]).optional(),
        status: z.enum(['draft', 'published', 'archived']).optional(),
    });

const objectIdString = z.string().refine((value) => Types.ObjectId.isValid(value), { message: 'Invalid id' });

/** Negative feedback on a recommended story: dismiss it, or mute its author. */
export const feedFeedbackSchema = z.discriminatedUnion('action', [
    z.object({ action: z.literal('not_interested'), storyId: objectIdString }),
    z.object({ action: z.literal('mute_author'), authorId: objectIdString }),
], { error: 'Unknown feedback action' });

/** Validates `data`, throwing a 400 with the first issue's message (mapped by `handleApiError`). */
export function parseOrThrow<T>(schema: z.ZodType<T>, data: unknown): T {
    const result = schema.safeParse(data);
    if (!result.success) {
        throw new HttpError(400, result.error.issues[0]?.message || 'Invalid request body');
    }
    return result.data;
}

import { NextRequest } from 'next/server';
import { z, ZodSchema, ZodError } from 'zod';
import { errors } from './error-handler';

export interface ValidationResult<T> {
    success: boolean;
    data?: T;
    error?: ZodError;
}

export function validateBody<T>(
    schema: ZodSchema<T>,
    body: unknown
): ValidationResult<T> {
    try {
        const data = schema.parse(body);
        return { success: true, data };
    } catch (error) {
        if (error instanceof ZodError) {
            return { success: false, error };
        }
        throw error;
    }
}

export function validateQuery<T>(
    schema: ZodSchema<T>,
    searchParams: URLSearchParams
): ValidationResult<T> {
    try {
        const params: Record<string, string | string[]> = {};

        searchParams.forEach((value, key) => {
            const existing = params[key];
            if (existing) {
                params[key] = Array.isArray(existing) ? [...existing, value] : [existing, value];
            } else {
                params[key] = value;
            }
        });

        const data = schema.parse(params);
        return { success: true, data };
    } catch (error) {
        if (error instanceof ZodError) {
            return { success: false, error };
        }
        throw error;
    }
}

export function formatZodError(error: ZodError): string {
    return error.issues
        .map((err: z.ZodIssue) => `${err.path.join('.')}: ${err.message}`)
        .join(', ');
}

export function throwValidationError(error: ZodError): never {
    const message = formatZodError(error);
    throw errors.validation(message, error.issues);
}

// Common validation schemas
export const schemas = {
    // Pagination
    pagination: z.object({
        limit: z.string().optional().transform(val => val ? parseInt(val, 10) : 20),
        cursor: z.string().optional(),
    }),

    // ID parameter
    id: z.object({
        id: z.string().min(1, 'ID is required'),
    }),

    // Story creation
    createStory: z.object({
        title: z.string().min(1, 'Title is required').max(200, 'Title too long'),
        description: z.string().max(1000, 'Description too long').optional(),
        genre: z.string().min(1, 'Genre is required'),
        tags: z.array(z.string()).max(10, 'Too many tags').optional(),
        isPublic: z.boolean().optional(),
    }),

    // Chapter creation
    createChapter: z.object({
        title: z.string().min(1, 'Title is required').max(200, 'Title too long'),
        content: z.string().min(1, 'Content is required'),
        storyId: z.string().min(1, 'Story ID is required'),
        order: z.number().int().min(0).optional(),
        branchType: z.enum(['main', 'branch', 'merge']).optional(),
        parentChapter: z.string().optional(),
    }),

    // Comment creation
    createComment: z.object({
        content: z.string().min(1, 'Content is required').max(2000, 'Comment too long'),
        targetId: z.string().min(1, 'Target ID is required'),
        targetType: z.enum(['story', 'chapter']),
        parentComment: z.string().optional(),
    }),

    // User registration
    register: z.object({
        username: z.string()
            .min(3, 'Username must be at least 3 characters')
            .max(30, 'Username too long')
            .regex(/^[a-zA-Z0-9_-]+$/, 'Username can only contain letters, numbers, underscores, and hyphens'),
        email: z.string().email('Invalid email address'),
        password: z.string()
            .min(8, 'Password must be at least 8 characters')
            .regex(/[A-Z]/, 'Password must contain at least one uppercase letter')
            .regex(/[a-z]/, 'Password must contain at least one lowercase letter')
            .regex(/[0-9]/, 'Password must contain at least one number'),
    }),

    // User login
    login: z.object({
        email: z.string().email('Invalid email address'),
        password: z.string().min(1, 'Password is required'),
    }),

    // Search query
    search: z.object({
        q: z.string().min(1, 'Search query is required'),
        genre: z.string().optional(),
        limit: z.string().optional().transform(val => val ? parseInt(val, 10) : 20),
    }),

    // Feed query
    feed: z.object({
        feed: z.enum(['foryou', 'following', 'trending', 'new']).optional(),
        genre: z.string().optional(),
        limit: z.string().optional().transform(val => val ? parseInt(val, 10) : 20),
        cursor: z.string().optional(),
    }),
};

import { NextResponse } from 'next/server';
import { HttpError } from '@/lib/api/transaction';
import { log } from '@/lib/log';

type ApiError = {
    name?: string;
    message?: string;
    code?: number;
    errors?: Record<string, { message?: string }>;
};

/**
 * The one place API routes turn a thrown error into a response: `HttpError`
 * keeps its status, known Mongo/Mongoose errors map to 4xx, and anything else
 * is logged and becomes a 500 with `fallbackMessage` (never the raw error).
 */
export function handleApiError(error: unknown, fallbackMessage: string) {
    // A guard inside a route (or inside a transaction callback) said exactly
    // what the caller should see. Honour it rather than flattening it to a 500.
    if (error instanceof HttpError) {
        return NextResponse.json(
            { error: error.message },
            { status: error.status }
        );
    }

    if (error instanceof SyntaxError) {
        return NextResponse.json(
            { error: 'Invalid JSON body' },
            { status: 400 }
        );
    }

    const apiError: ApiError = error && typeof error === 'object' ? error as ApiError : {};
    if (apiError.name === 'ValidationError') {
        const first = Object.values(apiError.errors || {})[0] as { message?: string } | undefined;
        const message = first?.message || 'Validation failed';
        return NextResponse.json(
            { error: message },
            { status: 400 }
        );
    }

    if (apiError.name === 'CastError') {
        return NextResponse.json(
            { error: 'Invalid id' },
            { status: 400 }
        );
    }

    if (apiError.code === 11000) {
        return NextResponse.json(
            { error: 'Duplicate record' },
            { status: 409 }
        );
    }

    // Only unexpected failures are logged: the 4xx branches above are answers, not incidents.
    log.error('api.unhandled_error', { context: fallbackMessage, error });
    return NextResponse.json(
        { error: fallbackMessage },
        { status: 500 }
    );
}

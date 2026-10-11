import { NextResponse } from 'next/server';
import { HttpError } from '@/lib/api/transaction';

type ApiError = {
    name?: string;
    message?: string;
    code?: number;
    errors?: Record<string, { message?: string }>;
};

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

    return NextResponse.json(
        { error: fallbackMessage },
        { status: 500 }
    );
}

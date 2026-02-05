import { NextResponse } from 'next/server';

type ApiError = {
    name?: string;
    message?: string;
    code?: number;
    errors?: Record<string, { message?: string }>;
};

export function handleApiError(error: ApiError, fallbackMessage: string) {
    if (error instanceof SyntaxError) {
        return NextResponse.json(
            { error: 'Invalid JSON body' },
            { status: 400 }
        );
    }

    if (error?.name === 'ValidationError') {
        const first = Object.values(error.errors || {})[0] as { message?: string } | undefined;
        const message = first?.message || 'Validation failed';
        return NextResponse.json(
            { error: message },
            { status: 400 }
        );
    }

    if (error?.name === 'CastError') {
        return NextResponse.json(
            { error: 'Invalid id' },
            { status: 400 }
        );
    }

    if (error?.code === 11000) {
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

import { NextResponse } from 'next/server';

export enum ErrorCode {
    // Authentication & Authorization
    AUTH_REQUIRED = 'AUTH_REQUIRED',
    INVALID_CREDENTIALS = 'INVALID_CREDENTIALS',
    TOKEN_EXPIRED = 'TOKEN_EXPIRED',
    FORBIDDEN = 'FORBIDDEN',

    // Validation
    VALIDATION_ERROR = 'VALIDATION_ERROR',
    INVALID_INPUT = 'INVALID_INPUT',
    MISSING_FIELD = 'MISSING_FIELD',

    // Resources
    NOT_FOUND = 'NOT_FOUND',
    ALREADY_EXISTS = 'ALREADY_EXISTS',
    CONFLICT = 'CONFLICT',

    // Rate Limiting
    RATE_LIMIT_EXCEEDED = 'RATE_LIMIT_EXCEEDED',

    // Server Errors
    INTERNAL_ERROR = 'INTERNAL_ERROR',
    DATABASE_ERROR = 'DATABASE_ERROR',
    EXTERNAL_SERVICE_ERROR = 'EXTERNAL_SERVICE_ERROR',
}

export interface ApiError {
    code: ErrorCode;
    message: string;
    status: number;
    details?: unknown;
    timestamp?: string;
}

const ERROR_STATUS_MAP: Record<ErrorCode, number> = {
    [ErrorCode.AUTH_REQUIRED]: 401,
    [ErrorCode.INVALID_CREDENTIALS]: 401,
    [ErrorCode.TOKEN_EXPIRED]: 401,
    [ErrorCode.FORBIDDEN]: 403,
    [ErrorCode.VALIDATION_ERROR]: 400,
    [ErrorCode.INVALID_INPUT]: 400,
    [ErrorCode.MISSING_FIELD]: 400,
    [ErrorCode.NOT_FOUND]: 404,
    [ErrorCode.ALREADY_EXISTS]: 409,
    [ErrorCode.CONFLICT]: 409,
    [ErrorCode.RATE_LIMIT_EXCEEDED]: 429,
    [ErrorCode.INTERNAL_ERROR]: 500,
    [ErrorCode.DATABASE_ERROR]: 500,
    [ErrorCode.EXTERNAL_SERVICE_ERROR]: 502,
};

export class AppError extends Error {
    code: ErrorCode;
    status: number;
    details?: unknown;

    constructor(code: ErrorCode, message: string, details?: unknown) {
        super(message);
        this.name = 'AppError';
        this.code = code;
        this.status = ERROR_STATUS_MAP[code];
        this.details = details;
    }
}

export function createErrorResponse(error: unknown): NextResponse {
    // Handle AppError instances
    if (error instanceof AppError) {
        const apiError: ApiError = {
            code: error.code,
            message: error.message,
            status: error.status,
            details: error.details,
            timestamp: new Date().toISOString(),
        };
        return NextResponse.json({ error: apiError }, { status: error.status });
    }

    // Handle standard Error instances
    if (error instanceof Error) {
        const apiError: ApiError = {
            code: ErrorCode.INTERNAL_ERROR,
            message: process.env.NODE_ENV === 'production'
                ? 'An unexpected error occurred'
                : error.message,
            status: 500,
            timestamp: new Date().toISOString(),
        };
        return NextResponse.json({ error: apiError }, { status: 500 });
    }

    // Handle unknown errors
    const apiError: ApiError = {
        code: ErrorCode.INTERNAL_ERROR,
        message: 'An unexpected error occurred',
        status: 500,
        timestamp: new Date().toISOString(),
    };
    return NextResponse.json({ error: apiError }, { status: 500 });
}

// Helper functions for common errors
export const errors = {
    authRequired: (message = 'Authentication required') =>
        new AppError(ErrorCode.AUTH_REQUIRED, message),

    invalidCredentials: (message = 'Invalid credentials') =>
        new AppError(ErrorCode.INVALID_CREDENTIALS, message),

    forbidden: (message = 'Access forbidden') =>
        new AppError(ErrorCode.FORBIDDEN, message),

    notFound: (resource: string) =>
        new AppError(ErrorCode.NOT_FOUND, `${resource} not found`),

    alreadyExists: (resource: string) =>
        new AppError(ErrorCode.ALREADY_EXISTS, `${resource} already exists`),

    validation: (message: string, details?: unknown) =>
        new AppError(ErrorCode.VALIDATION_ERROR, message, details),

    rateLimitExceeded: (message = 'Rate limit exceeded. Please try again later.') =>
        new AppError(ErrorCode.RATE_LIMIT_EXCEEDED, message),

    internal: (message = 'Internal server error') =>
        new AppError(ErrorCode.INTERNAL_ERROR, message),

    database: (message = 'Database operation failed') =>
        new AppError(ErrorCode.DATABASE_ERROR, message),
};

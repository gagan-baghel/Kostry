import { NextRequest, NextResponse } from 'next/server';

const ALLOWED_ORIGINS = process.env.ALLOWED_ORIGINS?.split(',') || [
    'http://localhost:3000',
    'http://localhost:3001',
];

const ALLOWED_METHODS = ['GET', 'POST', 'PUT', 'DELETE', 'PATCH', 'OPTIONS'];

const ALLOWED_HEADERS = [
    'Content-Type',
    'Authorization',
    'X-Requested-With',
    'Accept',
    'Origin',
];

export function corsHeaders(origin?: string | null): HeadersInit {
    const headers: HeadersInit = {
        'Access-Control-Allow-Methods': ALLOWED_METHODS.join(', '),
        'Access-Control-Allow-Headers': ALLOWED_HEADERS.join(', '),
        'Access-Control-Max-Age': '86400', // 24 hours
    };

    // Check if origin is allowed
    if (origin && (ALLOWED_ORIGINS.includes(origin) || ALLOWED_ORIGINS.includes('*'))) {
        headers['Access-Control-Allow-Origin'] = origin;
        headers['Access-Control-Allow-Credentials'] = 'true';
    } else if (process.env.NODE_ENV === 'development') {
        // Allow all origins in development
        headers['Access-Control-Allow-Origin'] = origin || '*';
        headers['Access-Control-Allow-Credentials'] = 'true';
    }

    return headers;
}

export function handleCors(request: NextRequest): NextResponse | null {
    const origin = request.headers.get('origin');

    // Handle preflight requests
    if (request.method === 'OPTIONS') {
        return new NextResponse(null, {
            status: 204,
            headers: corsHeaders(origin),
        });
    }

    return null;
}

export function addCorsHeaders(response: NextResponse, request: NextRequest): NextResponse {
    const origin = request.headers.get('origin');
    const headers = corsHeaders(origin);

    Object.entries(headers).forEach(([key, value]) => {
        response.headers.set(key, value as string);
    });

    return response;
}

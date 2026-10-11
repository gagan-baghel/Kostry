import { NextRequest, NextResponse } from 'next/server';

export function mutationGuard(request: NextRequest, requireJson = false): NextResponse | null {
    if (['GET', 'HEAD', 'OPTIONS'].includes(request.method)) return null;

    const origin = request.headers.get('origin');
    const fetchSite = request.headers.get('sec-fetch-site');
    if (
        (origin !== null && origin !== request.nextUrl.origin) ||
        (fetchSite !== null && !['same-origin', 'none'].includes(fetchSite))
    ) {
        return NextResponse.json({ error: 'Cross-origin mutations are not allowed' }, { status: 403 });
    }

    if (requireJson && request.headers.get('content-type')?.split(';')[0].trim().toLowerCase() !== 'application/json') {
        return NextResponse.json({ error: 'Content-Type must be application/json' }, { status: 415 });
    }
    return null;
}

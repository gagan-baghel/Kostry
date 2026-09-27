import { NextRequest, NextResponse } from 'next/server';
import { rateLimitGuard } from '@/lib/rate-limit';

const text = (value: unknown, max: number) => (typeof value === 'string' ? value.slice(0, max) : undefined);

/**
 * Browser crashes from the error boundaries (lib/client-errors.ts), written to
 * the server log as one JSON line each so they can be searched for
 * "[client-error]" in the Vercel logs. Nothing is stored.
 */
export async function POST(request: NextRequest) {
    // If the limiter's store is down, log anyway: an outage is exactly when
    // these reports matter most.
    const limited = await rateLimitGuard(
        request,
        { key: 'client-errors', limit: 20, windowMs: 60_000 },
        'Too many error reports.'
    ).catch(() => null);
    if (limited) return limited;

    const body = await request.json().catch(() => null);
    console.error('[client-error]', JSON.stringify({
        message: text(body?.message, 500),
        stack: text(body?.stack, 2000),
        digest: text(body?.digest, 100),
        path: text(body?.path, 300),
        userAgent: text(request.headers.get('user-agent'), 300),
    }));
    return new NextResponse(null, { status: 204 });
}

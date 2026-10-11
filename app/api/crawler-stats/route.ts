import { NextRequest, NextResponse } from 'next/server';
import { getAuthUser } from '@/lib/middleware/auth';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(request: NextRequest) {
    const user = await getAuthUser(request);
    if (!user || user.role !== 'admin') {
        // 404 rather than 403 — do not confirm the endpoint exists.
        return NextResponse.json({ error: 'Not found' }, { status: 404 });
    }

    return NextResponse.json({
        configured: false,
        loggingEnabled: process.env.CRAWLER_LOGGING === '1',
        message: 'Persistent crawler counters are disabled to avoid additional infrastructure. Optional CRAWLER_LOGGING=1 writes route-level events to your existing server logs.',
    }, { headers: { 'Cache-Control': 'private, no-store' } });
}

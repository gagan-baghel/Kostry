// File: app/api/health/route.ts
// Purpose: Liveness and database readiness for uptime monitoring. 200 when MongoDB answers a ping, 503 otherwise.
// Used by: .github/workflows/uptime.yml. Reveals no configuration, versions or error details.

import { NextResponse } from 'next/server';
import mongoose from 'mongoose';
import connectDB from '@/lib/mongodb';
import { log } from '@/lib/log';

export const dynamic = 'force-dynamic';

/** Well under the uptime check's own timeout, so a hung database reads as "down", not "no answer". */
const PING_TIMEOUT_MS = 3000;
const NO_STORE = { 'Cache-Control': 'no-store' };

async function pingDatabase(): Promise<boolean> {
    let timer: ReturnType<typeof setTimeout> | undefined;
    const timeout = new Promise<false>((resolve) => {
        timer = setTimeout(() => resolve(false), PING_TIMEOUT_MS);
    });
    const ping = (async () => {
        await connectDB();
        const db = mongoose.connection.db;
        if (!db) return false;
        await db.admin().ping();
        return true;
    })();
    try {
        return await Promise.race([ping, timeout]);
    } finally {
        clearTimeout(timer);
    }
}

export async function GET() {
    const startedAt = Date.now();
    let database: 'up' | 'down' = 'down';
    try {
        database = (await pingDatabase()) ? 'up' : 'down';
    } catch (error) {
        log.error('health.db_ping_failed', { error });
    }
    if (database === 'down') log.warn('health.degraded', { database });

    return NextResponse.json(
        { status: database === 'up' ? 'ok' : 'degraded', database, latencyMs: Date.now() - startedAt },
        { status: database === 'up' ? 200 : 503, headers: NO_STORE },
    );
}

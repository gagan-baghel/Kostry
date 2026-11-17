// File: app/api/notifications/route.ts
// Purpose: GET returns the viewer's notifications (marking them read); DELETE clears them all.
// Used by: The notifications page and the push service worker (`?peek`).

import { NextRequest, NextResponse } from 'next/server';
import connectDB from '@/lib/mongodb';
import { requireAuthUser } from '@/lib/middleware/auth';
import { handleApiError } from '@/lib/api/handle-api-error';
import { clampInt } from '@/lib/api/paginate';
import { rateLimitGuard } from '@/lib/rate-limit';
import { clearNotifications, listNotifications } from '@/lib/services/NotificationService';

const PRIVATE_HEADERS = { 'Cache-Control': 'private, no-store', Vary: 'Cookie' };

export async function GET(request: NextRequest) {
    try {
        await connectDB();
        const user = await requireAuthUser(request);
        const { searchParams } = new URL(request.url);
        const result = await listNotifications(user, {
            limit: clampInt(searchParams.get('limit'), 1, 50, 20),
            cursor: searchParams.get('cursor'),
            peek: searchParams.has('peek'),
        });
        return NextResponse.json(result, { headers: PRIVATE_HEADERS });
    } catch (error) {
        return handleApiError(error, 'Failed to fetch notifications');
    }
}

export async function DELETE(request: NextRequest) {
    try {
        const limited = await rateLimitGuard(
            request,
            { key: 'notifications:clear', limit: 20, windowMs: 60_000 },
            'Too many clear requests. Please slow down.',
        );
        if (limited) return limited;

        await connectDB();
        await clearNotifications(await requireAuthUser(request));
        return NextResponse.json({ message: 'Notifications cleared' }, { headers: PRIVATE_HEADERS });
    } catch (error) {
        return handleApiError(error, 'Failed to clear notifications');
    }
}

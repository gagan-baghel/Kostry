// File: app/api/push/route.ts
// Purpose: GET returns the VAPID public key (null when push is not configured); POST saves this browser's push subscription; DELETE removes it.
// Used by: lib/client/push.ts (the toggle on the notifications page).

import { NextRequest, NextResponse } from 'next/server';
import connectDB from '@/lib/mongodb';
import { requireAuthUser } from '@/lib/middleware/auth';
import { handleApiError } from '@/lib/api/handle-api-error';
import { readJsonObject } from '@/lib/api/read-json';
import { HttpError } from '@/lib/api/transaction';
import { rateLimitGuard } from '@/lib/rate-limit';
import { getVapidPublicKey, isAllowedPushEndpoint } from '@/lib/push';
import { removeSubscription, saveSubscription } from '@/lib/services/PushSubscriptionService';

const SUBSCRIBE_LIMIT = { key: 'push:subscribe', limit: 20, windowMs: 60_000 };

export async function GET() {
    return NextResponse.json({ publicKey: getVapidPublicKey() });
}

export async function POST(request: NextRequest) {
    try {
        const limited = await rateLimitGuard(request, SUBSCRIBE_LIMIT, 'Too many requests. Please slow down.');
        if (limited) return limited;
        if (!getVapidPublicKey()) throw new HttpError(503, 'Push notifications are not configured');

        const user = await requireAuthUser(request);
        const { endpoint } = await readJsonObject(request);
        if (!isAllowedPushEndpoint(endpoint)) throw new HttpError(400, 'Push endpoint is invalid');

        await connectDB();
        await saveSubscription(user._id, endpoint);
        return NextResponse.json({ subscribed: true });
    } catch (error) {
        return handleApiError(error, 'Failed to enable push notifications');
    }
}

export async function DELETE(request: NextRequest) {
    try {
        const limited = await rateLimitGuard(request, SUBSCRIBE_LIMIT, 'Too many requests. Please slow down.');
        if (limited) return limited;

        const user = await requireAuthUser(request);
        const endpoint = request.nextUrl.searchParams.get('endpoint');
        if (!endpoint) throw new HttpError(400, 'endpoint is required');

        await connectDB();
        await removeSubscription(user._id, endpoint);
        return NextResponse.json({ subscribed: false });
    } catch (error) {
        return handleApiError(error, 'Failed to disable push notifications');
    }
}

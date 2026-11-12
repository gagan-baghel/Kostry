// File: app/api/push/route.ts
// Purpose: GET returns the VAPID public key (null when push is not configured); POST saves this browser's push subscription; DELETE removes it.
// Used by: lib/client/push.ts (the toggle on the notifications page).

import { NextRequest, NextResponse } from 'next/server';
import connectDB from '@/lib/mongodb';
import PushSubscription from '@/lib/models/PushSubscription';
import { getAuthUser } from '@/lib/middleware/auth';
import { handleApiError } from '@/lib/api/handle-api-error';
import { readJsonObject } from '@/lib/api/read-json';
import { rateLimitGuard } from '@/lib/rate-limit';
import { getVapidPublicKey, isAllowedPushEndpoint } from '@/lib/push';

const MAX_SUBSCRIPTIONS_PER_USER = 10;

export async function GET() {
    return NextResponse.json({ publicKey: getVapidPublicKey() });
}

export async function POST(request: NextRequest) {
    try {
        const limited = await rateLimitGuard(
            request,
            { key: 'push:subscribe', limit: 20, windowMs: 60_000 },
            'Too many requests. Please slow down.'
        );
        if (limited) return limited;

        if (!getVapidPublicKey()) {
            return NextResponse.json({ error: 'Push notifications are not configured' }, { status: 503 });
        }

        const user = await getAuthUser(request);
        if (!user) {
            return NextResponse.json({ error: 'Authentication required' }, { status: 401 });
        }

        const { endpoint } = await readJsonObject(request);
        if (!isAllowedPushEndpoint(endpoint)) {
            return NextResponse.json({ error: 'Push endpoint is invalid' }, { status: 400 });
        }

        await connectDB();
        // Upsert by endpoint: on a shared browser the subscription follows
        // whoever signed in last, so nobody receives the previous user's pings.
        await PushSubscription.updateOne({ endpoint }, { $set: { user: user._id } }, { upsert: true });

        // Keep the newest few; old devices age out instead of piling up.
        const stale = await PushSubscription.find({ user: user._id })
            .sort({ updatedAt: -1 })
            .skip(MAX_SUBSCRIPTIONS_PER_USER)
            .select('_id')
            .lean();
        if (stale.length > 0) {
            await PushSubscription.deleteMany({ _id: { $in: stale.map((doc) => doc._id) } });
        }

        return NextResponse.json({ subscribed: true });
    } catch (error) {
        console.error('Push subscribe error:', error);
        return handleApiError(error, 'Failed to enable push notifications');
    }
}

export async function DELETE(request: NextRequest) {
    try {
        const limited = await rateLimitGuard(
            request,
            { key: 'push:subscribe', limit: 20, windowMs: 60_000 },
            'Too many requests. Please slow down.'
        );
        if (limited) return limited;

        const user = await getAuthUser(request);
        if (!user) {
            return NextResponse.json({ error: 'Authentication required' }, { status: 401 });
        }

        const endpoint = request.nextUrl.searchParams.get('endpoint');
        if (!endpoint) {
            return NextResponse.json({ error: 'endpoint is required' }, { status: 400 });
        }

        await connectDB();
        await PushSubscription.deleteOne({ user: user._id, endpoint });
        return NextResponse.json({ subscribed: false });
    } catch (error) {
        console.error('Push unsubscribe error:', error);
        return handleApiError(error, 'Failed to disable push notifications');
    }
}

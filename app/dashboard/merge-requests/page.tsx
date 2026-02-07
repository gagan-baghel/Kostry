import MergeRequestsPageShell from '@/components/dashboard/MergeRequestsPageShell';
import { headers } from 'next/headers';
import { getSiteUrl } from '@/lib/site';

export const dynamic = 'force-dynamic';

async function getInitialMergeRequests() {
    const headerStore = await headers();
    const host = headerStore.get('x-forwarded-host') || headerStore.get('host');
    const proto = headerStore.get('x-forwarded-proto') || 'http';
    const baseUrl = host ? `${proto}://${host}` : getSiteUrl();
    const cookie = headerStore.get('cookie');

    if (!cookie) {
        return { mergeRequests: [], counts: null };
    }

    try {
        const res = await fetch(`${baseUrl}/api/merge-requests?status=pending&includeCounts=1`, {
            cache: 'no-store',
            headers: { cookie },
        });
        if (!res.ok) {
            return { mergeRequests: [], counts: null };
        }
        const data = await res.json();
        return {
            mergeRequests: data.mergeRequests || [],
            counts: data.counts || null,
        };
    } catch {
        return { mergeRequests: [], counts: null };
    }
}

export default async function MergeRequestsPage() {
    const initial = await getInitialMergeRequests();
    return (
        <MergeRequestsPageShell
            initialRequests={initial.mergeRequests}
            initialCounts={initial.counts}
            initialTab="pending"
        />
    );
}

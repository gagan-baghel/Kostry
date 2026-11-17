'use client';

import { useSyncExternalStore } from 'react';
import { formatDate, type DateStyle } from '@/lib/utils/dates';

const SERVER_TIME_ZONE = 'UTC';
const noSubscription = () => () => {};
const browserTimeZone = () => Intl.DateTimeFormat().resolvedOptions().timeZone || SERVER_TIME_ZONE;

/**
 * A date in the reader's own time zone, without a hydration mismatch.
 *
 * The server and the hydrating client both render it in UTC (the server
 * snapshot), so the HTML matches exactly; React then re-renders just this text
 * in the browser's zone. Formatting with the local zone directly made the
 * server say "Sep 23" and the browser "Sep 24", and React rebuilt the whole
 * page on the client.
 */
export function LocalDate({
    value,
    format = 'medium',
    className,
}: {
    value: string | number | Date | null | undefined;
    format?: DateStyle;
    className?: string;
}) {
    const timeZone = useSyncExternalStore(noSubscription, browserTimeZone, () => SERVER_TIME_ZONE);
    const text = formatDate(value, format, timeZone);
    if (!text) return null;
    const iso = new Date(value as string | number | Date).toISOString();
    return (
        <time dateTime={iso} className={className}>
            {text}
        </time>
    );
}

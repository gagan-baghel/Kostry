/**
 * The one place dates are turned into text.
 *
 * Formatting depends on the time zone, and the server (UTC on Vercel, at build
 * time and at request time) and the reader's browser rarely share one. A date
 * formatted in whatever zone the code happens to run in therefore reads
 * differently in the server HTML and in the browser, which is a hydration
 * mismatch: React throws the server HTML away and rebuilds the page (sidebar
 * included) on the client. Always pass an explicit `timeZone`; in components,
 * use <LocalDate>, which does that safely.
 */

export type DateStyle = 'medium' | 'monthYear' | 'long';

const STYLES: Record<DateStyle, Intl.DateTimeFormatOptions> = {
    /** "Sep 24, 2026" */
    medium: { month: 'short', day: 'numeric', year: 'numeric' },
    /** "September 2026" */
    monthYear: { month: 'long', year: 'numeric' },
    /** "September 24, 2026" */
    long: { month: 'long', day: 'numeric', year: 'numeric' },
};

/** `value` as text in `timeZone`, or '' for a missing or invalid date. */
export function formatDate(
    value: string | number | Date | null | undefined,
    style: DateStyle,
    timeZone: string,
): string {
    if (value === null || value === undefined || value === '') return '';
    const date = value instanceof Date ? value : new Date(value);
    if (Number.isNaN(date.getTime())) return '';
    return new Intl.DateTimeFormat('en-US', { ...STYLES[style], timeZone }).format(date);
}

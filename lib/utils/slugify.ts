/**
 * URL slug from a title. ASCII only, so URLs never depend on percent-encoding
 * round-trips. A title with no ASCII letters or digits (Hindi, emoji, ...)
 * would slug to nothing, so it gets `fallback` instead; callers make it unique.
 */
export function slugify(text: string, fallback = 'untitled'): string {
    const slug = text
        .toString()
        .toLowerCase()
        .trim()
        .replace(/\s+/g, '-')        // Replace spaces with -
        .replace(/[^\w-]+/g, '')    // Remove all non-word chars
        .replace(/_+/g, '-')         // Underscores read as separators
        .replace(/--+/g, '-')      // Replace multiple - with single -
        .replace(/^-+/, '')          // Trim - from start of text
        .replace(/-+$/, '');         // Trim - from end of text
    return slug || fallback;
}

/**
 * Input sanitization middleware for XSS protection
 * Note: DOMPurify requires DOM, so we use a server-safe alternative
 */

// Server-safe HTML sanitization
export function sanitizeHtml(dirty: string): string {
    if (!dirty || typeof dirty !== 'string') return '';

    // Remove script tags and their content
    let clean = dirty.replace(/<script\b[^<]*(?:(?!<\/script>)<[^<]*)*<\/script>/gi, '');

    // Remove event handlers
    clean = clean.replace(/on\w+\s*=\s*["'][^"']*["']/gi, '');
    clean = clean.replace(/on\w+\s*=\s*[^\s>]*/gi, '');

    // Remove javascript: protocol
    clean = clean.replace(/javascript:/gi, '');

    // Remove data: protocol (can be used for XSS)
    clean = clean.replace(/data:text\/html/gi, '');

    return clean;
}

// Sanitize plain text (escape HTML)
export function sanitizeText(text: string): string {
    if (!text || typeof text !== 'string') return '';

    return text
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#x27;')
        .replace(/\//g, '&#x2F;');
}

// Sanitize object recursively
export function sanitizeObject<T extends Record<string, unknown>>(obj: T): T {
    const sanitized = { ...obj };

    for (const key in sanitized) {
        const value = sanitized[key];

        if (typeof value === 'string') {
            // Sanitize string values
            sanitized[key] = sanitizeText(value) as T[Extract<keyof T, string>];
        } else if (Array.isArray(value)) {
            // Sanitize array elements
            sanitized[key] = value.map(item =>
                typeof item === 'string' ? sanitizeText(item) :
                    typeof item === 'object' && item !== null ? sanitizeObject(item as Record<string, unknown>) :
                        item
            ) as T[Extract<keyof T, string>];
        } else if (typeof value === 'object' && value !== null) {
            // Recursively sanitize nested objects
            sanitized[key] = sanitizeObject(value as Record<string, unknown>) as T[Extract<keyof T, string>];
        }
    }

    return sanitized;
}

// Allowed HTML tags for rich text content (stories, chapters)
const ALLOWED_TAGS = [
    'p', 'br', 'strong', 'em', 'u', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6',
    'ul', 'ol', 'li', 'blockquote', 'a', 'code', 'pre'
];

// Sanitize rich text content (for story/chapter content)
export function sanitizeRichText(html: string): string {
    if (!html || typeof html !== 'string') return '';

    let clean = sanitizeHtml(html);

    // Remove tags not in allowed list
    const tagRegex = /<\/?([a-z][a-z0-9]*)\b[^>]*>/gi;
    clean = clean.replace(tagRegex, (match, tag) => {
        if (ALLOWED_TAGS.includes(tag.toLowerCase())) {
            // Keep allowed tags but remove dangerous attributes
            return match
                .replace(/on\w+\s*=\s*["'][^"']*["']/gi, '')
                .replace(/javascript:/gi, '')
                .replace(/data:/gi, '');
        }
        return ''; // Remove disallowed tags
    });

    return clean;
}

// Validate and sanitize email
export function sanitizeEmail(email: string): string {
    if (!email || typeof email !== 'string') return '';

    const trimmed = email.trim().toLowerCase();

    // Basic email validation
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!emailRegex.test(trimmed)) {
        return '';
    }

    return trimmed;
}

// Validate and sanitize username
export function sanitizeUsername(username: string): string {
    if (!username || typeof username !== 'string') return '';

    // Remove special characters, allow only alphanumeric, underscore, hyphen
    return username
        .trim()
        .toLowerCase()
        .replace(/[^a-z0-9_-]/g, '');
}

// Sanitize URL
export function sanitizeUrl(url: string): string {
    if (!url || typeof url !== 'string') return '';

    try {
        const parsed = new URL(url);

        // Only allow http and https protocols
        if (!['http:', 'https:'].includes(parsed.protocol)) {
            return '';
        }

        return parsed.toString();
    } catch {
        return '';
    }
}

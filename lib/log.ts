/**
 * Structured server logger: one JSON line per event, so Vercel's runtime logs
 * can be filtered by `level` and `event`. Vercel already tags every line with
 * its request id, which is the correlation id.
 *
 * Levels below LOG_LEVEL (default `info`, `debug` in development) are dropped.
 * Keys that look like secrets or PII are masked before anything is written.
 */

type Level = 'debug' | 'info' | 'warn' | 'error';
type Fields = Record<string, unknown>;

const LEVELS: Record<Level, number> = { debug: 10, info: 20, warn: 30, error: 40 };
const SENSITIVE_KEY = /pass(word)?|secret|token|cookie|authorization|email|^dob$|endpoint|^keys?$|p256dh|auth$/i;
const MAX_DEPTH = 4;

function threshold(): number {
    const configured = process.env.LOG_LEVEL as Level | undefined;
    if (configured && Object.hasOwn(LEVELS, configured)) return LEVELS[configured];
    return process.env.NODE_ENV === 'development' ? LEVELS.debug : LEVELS.info;
}

/** Masks a string so it can still be told apart from others: `ab***yz`. */
function mask(value: unknown): string {
    const text = String(value ?? '');
    return text.length <= 4 ? '***' : `${text.slice(0, 2)}***${text.slice(-2)}`;
}

const EMAIL = /[\w.+-]+@[\w-]+(?:\.[\w-]+)+/g;
const DUP_KEY = /dup key: \{[^}]*\}/g;

/** Error text can quote the offending value (Mongo duplicate-key errors do); keep the shape, drop the data. */
function scrubMessage(text: string): string {
    return text.replace(DUP_KEY, 'dup key: { *** }').replace(EMAIL, '***@***');
}

export function redact(value: unknown, depth = 0): unknown {
    if (value instanceof Error) {
        const code = (value as { code?: unknown }).code;
        return {
            name: value.name,
            message: scrubMessage(value.message),
            ...(code !== undefined && { code }),
            stack: value.stack && scrubMessage(value.stack),
        };
    }
    if (typeof value === 'string') return scrubMessage(value);
    if (value === null || typeof value !== 'object') return value;
    if (depth >= MAX_DEPTH) return '[truncated]';
    if (Array.isArray(value)) return value.map((item) => redact(item, depth + 1));
    if (typeof (value as { toHexString?: unknown }).toHexString === 'function') return String(value);
    if (value instanceof Date) return value.toISOString();

    const out: Fields = {};
    for (const [key, item] of Object.entries(value)) {
        out[key] = SENSITIVE_KEY.test(key) ? mask(item) : redact(item, depth + 1);
    }
    return out;
}

function write(level: Level, event: string, fields?: Fields) {
    if (LEVELS[level] < threshold()) return;
    let line: string;
    try {
        line = JSON.stringify({ level, event, time: new Date().toISOString(), ...(redact(fields ?? {}) as Fields) });
    } catch {
        line = JSON.stringify({ level, event, time: new Date().toISOString(), note: 'fields not serializable' });
    }
    // eslint-disable-next-line no-console -- this module is the one place that writes to the console
    (level === 'error' ? console.error : level === 'warn' ? console.warn : console.log)(line);
}

export const log = {
    debug: (event: string, fields?: Fields) => write('debug', event, fields),
    info: (event: string, fields?: Fields) => write('info', event, fields),
    warn: (event: string, fields?: Fields) => write('warn', event, fields),
    error: (event: string, fields?: Fields) => write('error', event, fields),
};

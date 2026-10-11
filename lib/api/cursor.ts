import { z } from 'zod';
import { HttpError } from '@/lib/api/transaction';

const objectId = z.string().regex(/^[a-f\d]{24}$/i);
const timestamp = z.string().datetime({ offset: true });
const dateCursorSchema = z.object({ createdAt: timestamp, _id: objectId });
const storyCursorSchema = z.object({
    _id: objectId,
    values: z.object({
        _id: objectId,
        createdAt: timestamp,
        'stats.totalLikes': z.number().finite().nonnegative().optional(),
        'stats.totalReads': z.number().finite().nonnegative().optional(),
    }).strict(),
});

function decode<T>(raw: string | null, schema: z.ZodType<T>): T | null {
    if (!raw) return null;
    try {
        if (raw.length > 2048 || !/^[A-Za-z0-9_-]+$/.test(raw)) throw new Error('encoding');
        return schema.parse(JSON.parse(Buffer.from(raw, 'base64url').toString('utf8')));
    } catch {
        throw new HttpError(400, 'Invalid pagination cursor');
    }
}

export function parseDateCursor(raw: string | null) {
    return decode(raw, dateCursorSchema);
}

export function parseStoryCursor(raw: string | null, fields: string[]) {
    const cursor = decode(raw, storyCursorSchema);
    if (cursor && (cursor._id !== cursor.values._id || fields.some(field => !(field in cursor.values)))) {
        throw new HttpError(400, 'Cursor does not match this sort order');
    }
    return cursor;
}

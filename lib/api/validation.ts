import mongoose from 'mongoose';

type StringFieldOptions = {
    field: string;
    min?: number;
    max?: number;
    trim?: boolean;
    allowEmpty?: boolean;
};

export function isValidObjectId(value: unknown): boolean {
    return typeof value === 'string' && mongoose.Types.ObjectId.isValid(value);
}

export function validateStringField(value: unknown, opts: StringFieldOptions): { ok: true; value: string } | { ok: false; error: string } {
    const { field, min = 1, max, trim = true, allowEmpty = false } = opts;

    if (typeof value !== 'string') {
        return { ok: false, error: `${field} must be a string` };
    }

    const processed = trim ? value.trim() : value;

    if (!allowEmpty && processed.length < min) {
        return { ok: false, error: `${field} is required` };
    }

    if (max !== undefined && processed.length > max) {
        return { ok: false, error: `${field} is too long (max ${max} characters)` };
    }

    return { ok: true, value: processed };
}

export function validateStringArray(
    value: unknown,
    opts: { field: string; maxItems: number; itemMaxLen: number }
): { ok: true; value: string[] } | { ok: false; error: string } {
    if (!Array.isArray(value)) {
        return { ok: false, error: `${opts.field} must be an array of strings` };
    }

    if (value.length > opts.maxItems) {
        return { ok: false, error: `${opts.field} has too many items (max ${opts.maxItems})` };
    }

    const cleaned: string[] = [];
    for (const item of value) {
        if (typeof item !== 'string') {
            return { ok: false, error: `${opts.field} must contain only strings` };
        }
        const trimmed = item.trim();
        if (trimmed.length === 0) continue;
        if (trimmed.length > opts.itemMaxLen) {
            return { ok: false, error: `${opts.field} item is too long (max ${opts.itemMaxLen} characters)` };
        }
        cleaned.push(trimmed);
    }

    return { ok: true, value: cleaned };
}

export function escapeRegExp(value: string): string {
    return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

export function normalizeOptionalString(
    value: unknown,
    options?: { max?: number; trim?: boolean }
): string | undefined {
    if (value === undefined || value === null) {
        return undefined;
    }

    if (typeof value !== 'string') {
        throw new TypeError('Expected an optional string value');
    }

    const processed = options?.trim === false ? value : value.trim();
    if (!processed) {
        return undefined;
    }

    if (options?.max !== undefined && processed.length > options.max) {
        throw new RangeError(`Value exceeds max length of ${options.max}`);
    }

    return processed;
}

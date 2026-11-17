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

export function validateStringField(
    value: unknown,
    opts: StringFieldOptions,
): { ok: true; value: string } | { ok: false; error: string } {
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

export function escapeRegExp(value: string): string {
    return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

export function normalizeOptionalString(
    value: unknown,
    options?: { max?: number; trim?: boolean },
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

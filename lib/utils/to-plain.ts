import type { Types } from 'mongoose';

/** The shape `T` takes after a JSON round trip: ObjectIds and Dates become strings. */
export type Plain<T> = T extends Date | Types.ObjectId
    ? string
    : T extends (infer U)[]
      ? Plain<U>[]
      : T extends object
        ? { [K in keyof T]: Plain<T[K]> }
        : T;

/**
 * Serializes lean documents for `unstable_cache` and Client Components, which
 * only accept plain JSON (ObjectId and Date are not).
 */
export function toPlain<T>(value: T): Plain<T> {
    return JSON.parse(JSON.stringify(value));
}

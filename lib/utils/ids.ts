/** The id of a ref that may or may not be populated (`ObjectId` or `{ _id }`). */
export function refId(ref: unknown): unknown {
    return ref && typeof ref === 'object' && '_id' in ref ? (ref as { _id: unknown })._id : ref;
}

/** True when two ids (ObjectId, string, or populated refs) point at the same document. */
export function sameId(a: unknown, b: unknown): boolean {
    const left = refId(a);
    const right = refId(b);
    return left != null && right != null && String(left) === String(right);
}

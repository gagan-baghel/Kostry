import mongoose from 'mongoose';

/**
 * An error that carries the HTTP status the caller should see.
 *
 * Route guards used to signal "stop, respond 404" by assigning to a captured
 * `let response` and manually calling `session.abortTransaction()` before
 * returning. That smuggles control flow through shared state: the transaction's
 * fate and the HTTP response are set in two separate places, and it is only
 * correct as long as every guard remembers to do both. Throwing does the same
 * job in one statement, aborts the transaction as a side effect of unwinding,
 * and is mapped to a response centrally in `handleApiError`.
 */
export class HttpError extends Error {
    readonly status: number;

    constructor(status: number, message: string) {
        super(message);
        this.name = 'HttpError';
        this.status = status;
    }
}

/** How many times to re-run the body after a racing duplicate-key collision. */
const MAX_DUPLICATE_KEY_ATTEMPTS = 3;

function isDuplicateKeyError(error: unknown): boolean {
    return (error as { code?: number } | null)?.code === 11000;
}

/**
 * Run `fn` inside a MongoDB transaction, retrying on the two failure modes that
 * are worth retrying, and returning whatever `fn` produces.
 *
 * Replaces the hand-rolled `while (retries < MAX) { startSession; try {
 * startTransaction ... commitTransaction } catch { abortTransaction; ... } }`
 * loop that was copy-pasted across the chapter and merge-request routes. Three
 * different shapes of that loop existed, each subtly different, and all of them
 * re-implemented what the driver already does:
 *
 * - `session.withTransaction` handles commit, abort-on-throw, and the retries
 *   the driver spec requires for `TransientTransactionError` and
 *   `UnknownTransactionCommitResult`. Those are the ones that must be retried
 *   *inside* the driver, because it knows the commit's true outcome.
 * - Duplicate-key (E11000) is ours to retry, not the driver's: it means another
 *   request claimed the same slug first, and the fix is to re-run the body so
 *   the contended value is recomputed. Hence the outer loop. (Branch ids come
 *   from a counter claimed inside the transaction, so two writers under one
 *   parent collide as a transient write conflict, which the driver retries.)
 *
 * IMPORTANT — `fn` may run more than once. It must therefore be free of
 * side effects on captured variables: return your result instead of pushing
 * into an array declared outside. The previous code pushed pending-notification
 * entries from inside the callback, so a single retry duplicated every one of
 * those notifications. Returning the result makes a retry naturally idempotent.
 */
export async function runInTransaction<T>(
    fn: (session: mongoose.ClientSession) => Promise<T>
): Promise<T> {
    let lastError: unknown;

    for (let attempt = 0; attempt < MAX_DUPLICATE_KEY_ATTEMPTS; attempt += 1) {
        const session = await mongoose.startSession();
        try {
            // `withTransaction` returns the callback's value and commits for us.
            return await session.withTransaction(() => fn(session));
        } catch (error) {
            lastError = error;
            // A deliberate guard failure (404/403/...) is the final answer, not
            // a race — retrying it would just fail the same way three times.
            if (error instanceof HttpError || !isDuplicateKeyError(error)) {
                throw error;
            }
        } finally {
            await session.endSession();
        }
    }

    throw lastError;
}

import mongoose from 'mongoose';

/**
 * Transaction wrapper utility for MongoDB operations
 * Provides automatic rollback on error
 */

export interface TransactionOptions {
    session?: mongoose.ClientSession;
    retries?: number;
}

export async function withTransaction<T>(
    operation: (session: mongoose.ClientSession) => Promise<T>,
    options: TransactionOptions = {}
): Promise<T> {
    const maxRetries = options.retries || 3;
    let lastError: Error | null = null;

    for (let attempt = 1; attempt <= maxRetries; attempt++) {
        const session = options.session || await mongoose.startSession();
        const shouldEndSession = !options.session; // Only end if we created it

        try {
            session.startTransaction();

            const result = await operation(session);

            await session.commitTransaction();

            if (shouldEndSession) {
                await session.endSession();
            }

            return result;
        } catch (error) {
            await session.abortTransaction();

            if (shouldEndSession) {
                await session.endSession();
            }

            lastError = error as Error;

            // Check if error is retryable
            if (isRetryableError(error) && attempt < maxRetries) {
                // Wait before retrying (exponential backoff)
                await new Promise(resolve => setTimeout(resolve, Math.min(100 * Math.pow(2, attempt), 1000)));
                continue;
            }

            // Not retryable or max retries reached
            throw error;
        }
    }

    throw lastError || new Error('Transaction failed after retries');
}

function isRetryableError(error: unknown): boolean {
    if (!error || typeof error !== 'object') return false;

    const err = error as { code?: number; errorLabels?: string[] };

    // MongoDB transient transaction errors
    if (err.errorLabels?.includes('TransientTransactionError')) {
        return true;
    }

    // Write conflict errors
    if (err.code === 112) { // WriteConflict
        return true;
    }

    return false;
}

/**
 * Example usage:
 * 
 * await withTransaction(async (session) => {
 *   const story = await Story.create([{ title: 'Test' }], { session });
 *   const chapter = await Chapter.create([{ story: story[0]._id, title: 'Chapter 1' }], { session });
 *   return { story: story[0], chapter: chapter[0] };
 * });
 */

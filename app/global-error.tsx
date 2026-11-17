'use client';

import { useEffect } from 'react';
import { reportClientError } from '@/lib/client-errors';

/**
 * Shown when the root layout itself crashes (app/error.tsx only covers pages
 * inside it). It replaces the layout, so it relies on nothing from it: no
 * providers and no stylesheet, hence the inline styles.
 */
export default function GlobalError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
    useEffect(() => {
        reportClientError(error);
    }, [error]);

    return (
        <html lang="en">
            <body
                style={{
                    margin: 0,
                    minHeight: '100vh',
                    display: 'grid',
                    placeItems: 'center',
                    padding: 16,
                    background: '#0a0a0a',
                    color: '#fafafa',
                    fontFamily: 'system-ui, sans-serif',
                    textAlign: 'center',
                }}
            >
                <div>
                    <h1 style={{ fontSize: 24, margin: '0 0 8px' }}>Something went wrong</h1>
                    <p style={{ color: '#a1a1aa', margin: '0 0 20px' }}>
                        An unexpected error occurred. Please try again.
                    </p>
                    <button
                        onClick={reset}
                        style={{
                            padding: '10px 24px',
                            borderRadius: 999,
                            border: 0,
                            background: '#fafafa',
                            color: '#0a0a0a',
                            fontWeight: 600,
                            cursor: 'pointer',
                        }}
                    >
                        Try again
                    </button>
                </div>
            </body>
        </html>
    );
}

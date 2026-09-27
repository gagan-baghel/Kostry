/**
 * Send a browser-side crash to the server log, where it lands next to server
 * errors in the Vercel runtime logs. Without this, a page that breaks in the
 * browser leaves no trace anywhere we can see.
 */
export function reportClientError(error: Error & { digest?: string }) {
    try {
        const body = JSON.stringify({
            message: String(error?.message || error),
            stack: error?.stack,
            digest: error?.digest,
            path: window.location.pathname,
        });
        const sent = navigator.sendBeacon?.('/api/client-errors', new Blob([body], { type: 'application/json' }));
        if (!sent) {
            void fetch('/api/client-errors', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body,
                keepalive: true,
            }).catch(() => {});
        }
    } catch {
        // Reporting must never throw from inside an error handler.
    }
}

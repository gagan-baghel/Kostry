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

/**
 * Inlined first in <head>: reports uncaught browser errors (up to 5 per page)
 * to /api/client-errors. It runs before any app code, so it also catches
 * errors React raises while hydrating, such as a hydration mismatch, which are
 * otherwise invisible in production: the page just silently re-renders on the
 * client. Each report lands in the Vercel logs as event `client_error`.
 */
export const EARLY_ERROR_REPORTER_SCRIPT = `try{var n=0;addEventListener('error',function(e){if(n++>=5)return;var b=JSON.stringify({message:String(e.message||(e.error&&e.error.message)||'error').slice(0,500),stack:e.error&&e.error.stack?String(e.error.stack).slice(0,2000):undefined,path:location.pathname});navigator.sendBeacon&&navigator.sendBeacon('/api/client-errors',new Blob([b],{type:'application/json'}))})}catch(e){}`;

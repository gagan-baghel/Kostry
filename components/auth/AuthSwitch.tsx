'use client';

import type { ReactNode } from 'react';
import { useAuth } from '@/lib/contexts/AuthContext';

/**
 * Renders `signedIn` or `signedOut` without ever flashing the wrong one.
 *
 * While the session check is in flight both are rendered, wrapped in
 * `.auth-in` / `.auth-out`; the injected auth-hint style keeps only the one matching the
 * sign-in hint set before first paint (app/layout.tsx). Checking `user` alone
 * showed every signed-in reader the signed-out variant until /api/auth/me
 * answered. `signedInPending` replaces `signedIn` during that window when it
 * needs data the session check provides (a skeleton, typically).
 */
export function AuthSwitch({
    signedIn,
    signedOut,
    signedInPending,
}: {
    signedIn: ReactNode;
    signedOut: ReactNode;
    signedInPending?: ReactNode;
}) {
    const { user, loading } = useAuth();
    if (user) return <>{signedIn}</>;
    if (!loading) return <>{signedOut}</>;
    return (
        <>
            <div className="auth-in contents">{signedInPending ?? signedIn}</div>
            <div className="auth-out contents">{signedOut}</div>
        </>
    );
}

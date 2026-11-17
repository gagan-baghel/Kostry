'use client';

import { useRef, useState, type PointerEvent } from 'react';
import { ChevronsRight, Loader2 } from 'lucide-react';
import { useAuth } from '@/lib/contexts/AuthContext';
import { isCompletedLoginGesture } from '@/lib/client/swipe-login';
import type { RememberedAccount } from '@/lib/client/remembered-account';

export type GoogleOAuth2 = {
    initCodeClient: (options: {
        client_id: string;
        scope: string;
        ux_mode: 'popup';
        include_granted_scopes: boolean;
        login_hint?: string;
        callback: (response: { code?: string; error?: string }) => void;
        error_callback: (error: { type?: string }) => void;
    }) => { requestCode: () => void };
};

type Props = {
    clientId: string;
    ready: boolean;
    /** Who signed in here last, if anyone: shown on the control and sent to Google as a hint. */
    account?: RememberedAccount | null;
    onForgetAccount?: () => void;
    onSuccess?: (result: { wasCreated: boolean; needsOnboarding: boolean }) => void;
    onError?: (message: string) => void;
};

export function GoogleSwipeSignIn({ clientId, ready, account, onForgetAccount, onSuccess, onError }: Props) {
    const firstName = account?.name.trim().split(/\s+/)[0] || '';
    const { googleLogin } = useAuth();
    const [busy, setBusy] = useState(false);
    const [offset, setOffset] = useState(0);
    const pending = useRef(false);
    const suppressClick = useRef(false);
    const drag = useRef<{ pointerId: number; startX: number; startY: number; travel: number } | null>(null);

    const reset = () => {
        pending.current = false;
        setBusy(false);
        setOffset(0);
    };
    const startLogin = () => {
        if (!ready || pending.current) return;
        const oauth = window.google?.accounts?.oauth2;
        if (!oauth) {
            onError?.('Google sign-in is unavailable. Please reload and try again.');
            return;
        }
        pending.current = true;
        setBusy(true);
        onError?.('');
        try {
            const client = oauth.initCodeClient({
                client_id: clientId,
                scope: 'openid email profile',
                ux_mode: 'popup',
                include_granted_scopes: false,
                // With a hint Google skips its account chooser for a returning reader.
                ...(account ? { login_hint: account.email } : {}),
                callback: async (response) => {
                    try {
                        if (!response.code || response.error)
                            throw new Error('Google sign-in was not completed. Please try again.');
                        const result = await googleLogin({ code: response.code });
                        onSuccess?.(result);
                    } catch (error) {
                        onError?.(error instanceof Error ? error.message : 'Google sign-in failed. Please try again.');
                    } finally {
                        reset();
                    }
                },
                error_callback: (error) => {
                    reset();
                    onError?.(
                        error.type === 'popup_closed'
                            ? 'Sign-in was canceled. Tap or swipe to try again.'
                            : 'Google could not open. Allow pop-ups for this site, then try again.',
                    );
                },
            });
            client.requestCode();
        } catch {
            reset();
            onError?.('Google could not open. Please try again.');
        }
    };

    const pointerDown = (event: PointerEvent<HTMLButtonElement>) => {
        suppressClick.current = false;
        if (!ready || busy || !event.isPrimary || event.button !== 0) return;
        if (!(event.target as Element).closest('[data-swipe-handle]')) return;
        drag.current = {
            pointerId: event.pointerId,
            startX: event.clientX,
            startY: event.clientY,
            travel: Math.max(1, event.currentTarget.clientWidth - 56),
        };
        event.currentTarget.setPointerCapture(event.pointerId);
    };
    const pointerUp = (event: PointerEvent<HTMLButtonElement>) => {
        const gesture = drag.current;
        if (!gesture || gesture.pointerId !== event.pointerId) return;
        drag.current = null;
        suppressClick.current = true;
        setOffset(0);
        if (isCompletedLoginGesture(event.clientX - gesture.startX, event.clientY - gesture.startY, gesture.travel))
            startLogin();
    };
    const cancelDrag = () => {
        if (!drag.current) return;
        drag.current = null;
        suppressClick.current = true;
        setOffset(0);
    };

    return (
        <div className="mx-auto w-full max-w-[360px] space-y-2">
            <button
                type="button"
                aria-label={account ? `Continue as ${firstName || account.email} with Google` : 'Continue with Google'}
                aria-busy={busy}
                disabled={!ready || busy}
                onPointerDown={pointerDown}
                onPointerMove={(event) => {
                    const gesture = drag.current;
                    if (!gesture || gesture.pointerId !== event.pointerId) return;
                    setOffset(Math.max(0, Math.min(gesture.travel, event.clientX - gesture.startX)));
                }}
                onPointerUp={pointerUp}
                onPointerCancel={cancelDrag}
                onLostPointerCapture={cancelDrag}
                data-account={account ? '' : undefined}
                onClick={(event) => {
                    if (suppressClick.current && event.detail !== 0) {
                        suppressClick.current = false;
                        return;
                    }
                    suppressClick.current = false;
                    startLogin();
                }}
                className="relative flex h-14 w-full touch-pan-y select-none items-center overflow-hidden rounded-full border border-[#8e918f] bg-[#131314] justify-center data-[account]:justify-start pl-16 pr-10 text-sm font-medium text-[#e3e3e3] transition-colors hover:bg-[#202124] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 focus-visible:ring-offset-background disabled:cursor-wait disabled:opacity-60"
            >
                <span
                    aria-hidden="true"
                    data-swipe-handle
                    className="absolute left-1 top-1 flex h-12 w-12 cursor-grab items-center justify-center rounded-full bg-white active:cursor-grabbing"
                    style={{ transform: `translateX(${offset}px)` }}
                >
                    {busy ? (
                        <Loader2 className="h-5 w-5 animate-spin text-black motion-reduce:animate-none" />
                    ) : (
                        <svg width="24" height="24" viewBox="0 0 48 48" focusable="false">
                            <path
                                fill="#EA4335"
                                d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5Z"
                            />
                            <path
                                fill="#4285F4"
                                d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6C44.4 38.03 46.98 31.87 46.98 24.55Z"
                            />
                            <path
                                fill="#FBBC05"
                                d="M10.53 28.59A14.4 14.4 0 0 1 9.75 24c0-1.59.27-3.13.76-4.59l-7.98-6.19A23.87 23.87 0 0 0 0 24c0 3.87.93 7.53 2.56 10.78l7.97-6.19Z"
                            />
                            <path
                                fill="#34A853"
                                d="M24 48c6.48 0 11.93-2.13 15.91-5.8l-7.73-6c-2.15 1.45-4.92 2.3-8.18 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48Z"
                            />
                        </svg>
                    )}
                </span>
                <span className="min-w-0 transition-opacity duration-150" style={{ opacity: offset > 24 ? 0 : 1 }}>
                    {busy ? (
                        'Opening Google…'
                    ) : account ? (
                        <span className="flex flex-col items-start leading-tight">
                            <span className="max-w-full truncate">Continue as {firstName || 'you'}</span>
                            <span className="max-w-full truncate text-xs font-normal text-[#c4c7c5]">
                                {account.email}
                            </span>
                        </span>
                    ) : (
                        'Continue with Google'
                    )}
                </span>
                {!busy && <ChevronsRight aria-hidden="true" className="absolute right-3 h-5 w-5 text-primary" />}
            </button>
            <p className="text-center text-xs text-muted-foreground" aria-live="polite">
                {busy ? 'Complete sign-in in the Google window' : 'Tap, or slide the Google logo right →'}
            </p>
            {account && !busy && (
                <button
                    type="button"
                    onClick={onForgetAccount}
                    className="mx-auto block text-xs text-muted-foreground underline underline-offset-2 hover:text-foreground"
                >
                    Not {firstName || 'you'}? Use another account
                </button>
            )}
        </div>
    );
}

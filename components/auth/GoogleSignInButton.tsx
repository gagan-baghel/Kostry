'use client';

import { useEffect, useEffectEvent, useRef, useState } from 'react';
import Script from 'next/script';
import Link from 'next/link';
import { Loader2 } from 'lucide-react';
import { GoogleSwipeSignIn, type GoogleOAuth2 } from './GoogleSwipeSignIn';
import { useAuth } from '@/lib/contexts/AuthContext';
import { forgetAccount, getRememberedAccount, type RememberedAccount } from '@/lib/client/remembered-account';
import { errorMessage } from '@/lib/client/api';

type GoogleSignInButtonProps = {
    clientId: string | null;
    swipeEnabled?: boolean;
    context?: 'signin' | 'signup';
    buttonText?: 'signin_with' | 'signup_with' | 'continue_with' | 'signin';
    onSuccess?: (result: { wasCreated: boolean; needsOnboarding: boolean }) => void;
    onError?: (message: string) => void;
    showDivider?: boolean;
};

declare global {
    interface Window {
        google?: {
            accounts?: {
                oauth2?: GoogleOAuth2;
                id?: {
                    initialize: (options: {
                        client_id: string;
                        callback: (response: { credential?: string }) => void;
                        ux_mode?: 'popup' | 'redirect';
                        context?: 'signin' | 'signup';
                        text?: 'signin_with' | 'signup_with' | 'continue_with' | 'signin';
                    }) => void;
                    renderButton: (parent: HTMLElement, options: Record<string, string | number>) => void;
                };
            };
        };
    }
}

export function GoogleSignInButton({
    clientId,
    swipeEnabled = false,
    context = 'signin',
    buttonText = 'continue_with',
    onSuccess,
    onError,
    showDivider = true,
}: GoogleSignInButtonProps) {
    const { googleLogin } = useAuth();
    const buttonRef = useRef<HTMLDivElement | null>(null);
    const [scriptLoaded, setScriptLoaded] = useState(false);
    const [submitting, setSubmitting] = useState(false);
    const [scriptFailed, setScriptFailed] = useState(false);
    const [account, setAccount] = useState<RememberedAccount | null>(null);
    // The custom control is the only way in when it is on, so it must never be
    // a dead end: anyone it fails for can switch to Google's own button.
    const [useStandard, setUseStandard] = useState(false);
    const swipe = swipeEnabled && !useStandard;

    // An effect event, so the latest callbacks are used without re-running the
    // effect: callers pass inline handlers, and re-running it on every render
    // re-initialized Google and redrew (flickered) the button each time.
    const handleCredential = useEffectEvent(async (response: { credential?: string }) => {
        const credential = response?.credential;
        if (!credential) {
            onError?.('Google did not return a sign-in credential.');
            return;
        }

        setSubmitting(true);
        try {
            const result = await googleLogin(credential);
            onSuccess?.({
                wasCreated: result.wasCreated,
                needsOnboarding: result.needsOnboarding,
            });
        } catch (error) {
            onError?.(errorMessage(error, 'Failed to sign in with Google.'));
        } finally {
            setSubmitting(false);
        }
    });

    useEffect(() => {
        if (swipe) return;
        if (!clientId || !scriptLoaded || !buttonRef.current || !window.google?.accounts?.id) {
            return;
        }

        const container = buttonRef.current;
        const googleIdentity = window.google.accounts.id;
        googleIdentity.initialize({
            client_id: clientId,
            context,
            ux_mode: 'popup',
            callback: (response) => handleCredential(response),
        });
        let renderedWidth = 0;
        const renderButton = () => {
            const width = Math.floor(Math.min(320, container.clientWidth));
            if (width <= 0 || width === renderedWidth) return;
            renderedWidth = width;
            container.innerHTML = '';
            googleIdentity.renderButton(container, {
                type: 'standard',
                theme: 'filled_black',
                text: buttonText,
                shape: 'pill',
                size: 'large',
                width,
            });
        };
        renderButton();
        const observer = new ResizeObserver(renderButton);
        observer.observe(container);
        return () => {
            observer.disconnect();
            container.innerHTML = '';
        };
    }, [buttonText, clientId, context, scriptLoaded, swipe]);

    // After mount: localStorage does not exist during server rendering.
    useEffect(() => {
        setAccount(getRememberedAccount());
    }, []);

    if (!clientId) {
        return null;
    }

    return (
        <div className="space-y-3">
            {/* onReady, not onLoad: onLoad fires only the first time the script
                loads, so coming back to this page in the same session (log out,
                then Login) never rendered the button. onReady fires on every mount. */}
            <Script
                src="https://accounts.google.com/gsi/client"
                strategy="afterInteractive"
                onReady={() => {
                    setScriptLoaded(true);
                    setScriptFailed(false);
                }}
                onError={() => {
                    setScriptFailed(true);
                    onError?.(
                        'Google sign-in could not load. Please check your connection or content blocker, then reload.',
                    );
                }}
            />
            {showDivider && (
                <div className="relative py-2">
                    <div className="absolute inset-0 flex items-center">
                        <div className="w-full border-t border-border"></div>
                    </div>
                    <div className="relative flex justify-center text-xs uppercase">
                        <span className="bg-card/30 px-2 text-muted-foreground font-bold">OR</span>
                    </div>
                </div>
            )}
            {swipe ? (
                <GoogleSwipeSignIn
                    clientId={clientId}
                    ready={scriptLoaded && !scriptFailed}
                    account={account || null}
                    onForgetAccount={() => {
                        forgetAccount();
                        setAccount(null);
                    }}
                    onSuccess={onSuccess}
                    onError={onError}
                />
            ) : (
                <div className="relative flex min-h-11 justify-center">
                    {/* Holds the button's place while Google's script loads. */}
                    {!scriptLoaded && !scriptFailed && (
                        <div
                            aria-hidden="true"
                            className="absolute inset-y-0 left-1/2 w-[320px] max-w-full -translate-x-1/2 rounded-full bg-muted shimmer"
                        />
                    )}
                    <div
                        ref={buttonRef}
                        style={{ colorScheme: 'light' }}
                        className={`flex w-full max-w-[320px] justify-center ${submitting ? 'opacity-60 pointer-events-none' : ''}`}
                        aria-busy={submitting}
                    />
                </div>
            )}
            {swipe && (
                <button
                    type="button"
                    onClick={() => {
                        onError?.('');
                        setUseStandard(true);
                    }}
                    className="mx-auto block text-xs text-muted-foreground underline underline-offset-2 hover:text-foreground"
                >
                    Trouble signing in? Use the standard Google button
                </button>
            )}
            {scriptFailed && (
                <p role="alert" className="text-center text-sm text-destructive">
                    Google sign-in is unavailable. Check your connection or content blocker, then reload.
                </p>
            )}
            {/* Sign-in is the only way in, so this is where the Terms are agreed to. */}
            <p className="mx-auto max-w-xs text-center text-xs text-muted-foreground">
                By continuing, you agree to our{' '}
                <Link href="/terms" className="underline hover:text-foreground">
                    Terms
                </Link>{' '}
                and{' '}
                <Link href="/privacy" className="underline hover:text-foreground">
                    Privacy Policy
                </Link>
                , and confirm you are 13 or older.
            </p>
            {submitting && (
                <div className="flex items-center justify-center gap-2 text-sm text-muted-foreground">
                    <Loader2 className="h-4 w-4 animate-spin" />
                    Connecting to Google...
                </div>
            )}
        </div>
    );
}

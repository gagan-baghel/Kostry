'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import Image from 'next/image';
import { MainLayout } from '@/components/layout/MainLayout';
import { GoogleSignInButton } from '@/components/auth/GoogleSignInButton';
import { useAuth } from '@/lib/contexts/AuthContext';
import { BranchArt } from '@/components/motion/BranchArt';

type LoginPageClientProps = {
    googleClientId: string | null;
    swipeEnabled?: boolean;
    nextUrl: string;
};

function getOnboardingHref(nextUrl: string) {
    const params = new URLSearchParams();
    params.set('onboarding', '1');

    if (nextUrl && nextUrl !== '/') {
        params.set('next', nextUrl);
    }

    return `/settings/profile?${params.toString()}`;
}

export default function LoginPageClient({ googleClientId, nextUrl, swipeEnabled = false }: LoginPageClientProps) {
    const { user, loading } = useAuth();
    const router = useRouter();
    const [error, setError] = useState('');

    useEffect(() => {
        if (loading || !user) {
            return;
        }

        if (user.needsOnboarding) {
            router.replace(getOnboardingHref(nextUrl));
            return;
        }

        router.replace(nextUrl);
    }, [loading, nextUrl, router, user]);

    return (
        <MainLayout>
            <div className="relative isolate overflow-x-clip flex flex-col items-center justify-center min-h-[85vh] px-3 sm:px-4">
                <div className="aurora -z-10" aria-hidden="true" />
                <BranchArt className="absolute left-1/2 top-[18%] -z-10 w-[140%] max-w-none -translate-x-1/2 opacity-30 [mask-image:radial-gradient(closest-side,black_40%,transparent)]" />
                <div className="w-full max-w-md space-y-4 sm:space-y-6">
                    <div className="text-center">
                        <Link href="/" className="inline-block">
                            <Image
                                src="/icon.svg"
                                alt="Kostry logo"
                                width={56}
                                height={56}
                                className="mx-auto mb-4 h-14 w-14 object-contain animate-[spin-in_1s_var(--ease-bounce)_backwards] transition-[rotate,scale] duration-700 ease-spring hover:rotate-[60deg] hover:scale-110"
                                priority
                            />
                        </Link>
                        <h1 className="text-3xl font-black tracking-tight text-foreground animate-rise [animation-delay:120ms]">
                            Continue with Google
                        </h1>
                        {/* One door. Deliberately says nothing about "signing in"
                            vs "signing up" — the user should not have to know
                            which one they are doing, and the flow resolves it. */}
                        <p className="mt-2 text-sm text-muted-foreground animate-rise [animation-delay:200ms]">
                            Kostry recognises your account automatically. We&apos;ll set up your profile the first time.
                        </p>
                    </div>

                    <div className="space-y-3 rounded-2xl border border-border bg-card/40 p-4 backdrop-blur-md shadow-2xl shadow-black/40 sm:space-y-4 sm:p-6 animate-rise [animation-delay:300ms]">
                        {error && (
                            <div className="rounded-xl border border-destructive/20 bg-destructive/10 p-3 text-sm font-medium text-destructive">
                                {error}
                            </div>
                        )}

                        <GoogleSignInButton
                            clientId={googleClientId}
                            swipeEnabled={swipeEnabled}
                            buttonText="continue_with"
                            context="signin"
                            onSuccess={({ needsOnboarding }) => {
                                router.push(needsOnboarding ? getOnboardingHref(nextUrl) : nextUrl);
                            }}
                            onError={setError}
                            showDivider={false}
                        />

                        {!googleClientId && (
                            <div className="rounded-xl border border-destructive/20 bg-destructive/10 p-3 text-sm font-medium text-destructive">
                                Google sign-in is not configured. Add <code>GOOGLE_CLIENT_ID</code> to the server
                                environment and reload this page.
                            </div>
                        )}
                    </div>

                    <div className="rounded-xl border border-border/50 bg-card/20 p-4 text-center text-sm text-muted-foreground backdrop-blur-sm animate-rise [animation-delay:400ms]">
                        Google is the only way to sign in to Kostry. There is no separate password.
                    </div>
                </div>
            </div>
        </MainLayout>
    );
}

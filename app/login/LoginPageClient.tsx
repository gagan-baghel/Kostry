'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import Image from 'next/image';
import { MainLayout } from '@/components/layout/MainLayout';
import { GoogleSignInButton } from '@/components/auth/GoogleSignInButton';
import { useAuth } from '@/lib/contexts/AuthContext';

type LoginPageClientProps = {
    googleClientId: string | null;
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

export default function LoginPageClient({ googleClientId, nextUrl }: LoginPageClientProps) {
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
            <div className="flex flex-col items-center justify-center min-h-[85vh] px-3 sm:px-4">
                <div className="w-full max-w-md space-y-4 sm:space-y-6">
                    <div className="text-center">
                        <Link href="/" className="inline-block">
                            <Image
                                src="/icon.svg"
                                alt="Kostry logo"
                                width={56}
                                height={56}
                                className="mx-auto mb-4 h-14 w-14 object-contain"
                                priority
                            />
                        </Link>
                        <h1 className="text-3xl font-black tracking-tight text-foreground">Continue with Google</h1>
                        {/* One door. Deliberately says nothing about "signing in"
                            vs "signing up" — the user should not have to know
                            which one they are doing, and the flow resolves it. */}
                        <p className="mt-2 text-sm text-muted-foreground">
                            Kostry recognises your account automatically. We&apos;ll set up your profile the first time.
                        </p>
                    </div>

                    <div className="space-y-3 rounded-2xl border border-border bg-card/30 p-4 backdrop-blur-sm sm:space-y-4 sm:p-6">
                        {error && (
                            <div className="rounded-xl border border-destructive/20 bg-destructive/10 p-3 text-sm font-medium text-destructive">
                                {error}
                            </div>
                        )}

                        <GoogleSignInButton
                            clientId={googleClientId}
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
                                Google sign-in is not configured. Add <code>GOOGLE_CLIENT_ID</code> to the server environment and reload this page.
                            </div>
                        )}
                    </div>

                    <div className="rounded-xl border border-border/50 bg-card/20 p-4 text-center text-sm text-muted-foreground">
                        Google is the only way to sign in to Kostry. There is no separate password.
                    </div>
                </div>
            </div>
        </MainLayout>
    );
}

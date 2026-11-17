'use client';

import { useEffect } from 'react';
import Link from 'next/link';
import { MainLayout } from '@/components/layout/MainLayout';
import { Button } from '@/components/ui/button';
import { reportClientError } from '@/lib/client-errors';

export default function GlobalError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
    useEffect(() => {
        console.error('Global error boundary:', error);
        reportClientError(error);
    }, [error]);

    return (
        <MainLayout>
            <div className="min-h-[70vh] flex items-center justify-center px-4">
                <div className="max-w-md w-full text-center space-y-4 bg-card/30 border border-border rounded-2xl p-6 sm:p-8">
                    <div className="mx-auto h-12 w-12 rounded-full bg-destructive/10 border border-destructive/20 flex items-center justify-center text-destructive text-xl font-black animate-[pop_0.7s_var(--ease-bounce)_backwards]">
                        !
                    </div>
                    <h1 className="text-2xl font-black text-foreground animate-rise [animation-delay:120ms]">
                        Something went wrong
                    </h1>
                    <p className="text-sm text-muted-foreground">
                        An unexpected error occurred. You can try again or go back home.
                    </p>
                    <div className="flex items-center justify-center gap-2">
                        <Button onClick={reset} className="rounded-full px-6">
                            Try again
                        </Button>
                        <Button asChild variant="outline" className="rounded-full px-6">
                            <Link href="/">Go home</Link>
                        </Button>
                    </div>
                </div>
            </div>
        </MainLayout>
    );
}

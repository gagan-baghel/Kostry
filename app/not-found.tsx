import Link from 'next/link';
import { MainLayout } from '@/components/layout/MainLayout';
import { Button } from '@/components/ui/button';
import { BranchArt } from '@/components/motion/BranchArt';

export default function NotFound() {
    return (
        <MainLayout>
            <div className="relative isolate overflow-hidden min-h-[70vh] flex items-center justify-center px-4">
                <BranchArt className="absolute left-1/2 top-1/2 -z-10 w-[130%] max-w-none -translate-x-1/2 -translate-y-1/2 opacity-25 [mask-image:radial-gradient(closest-side,black_35%,transparent)]" />
                <div className="max-w-md w-full text-center space-y-4 bg-card/40 backdrop-blur-md border border-border rounded-2xl p-6 sm:p-8 shadow-2xl shadow-black/40">
                    <div className="relative mx-auto h-12 w-12">
                        <span
                            aria-hidden="true"
                            className="absolute inset-0 rounded-full border border-primary/40 animate-ripple [animation-delay:0.8s]"
                        />
                        <div className="relative h-12 w-12 rounded-full bg-primary/10 border border-primary/20 flex items-center justify-center text-primary text-xl font-black animate-[pop_0.7s_var(--ease-bounce)_0.1s_backwards]">
                            404
                        </div>
                    </div>
                    <h1 className="text-2xl font-black text-foreground animate-rise [animation-delay:180ms]">
                        Page not found
                    </h1>
                    <p className="text-sm text-muted-foreground animate-rise [animation-delay:260ms]">
                        The page you’re looking for doesn’t exist or has moved.
                    </p>
                    <div className="flex items-center justify-center gap-2 animate-rise [animation-delay:340ms]">
                        <Button asChild className="rounded-full px-6">
                            <Link href="/">Go home</Link>
                        </Button>
                        <Button asChild variant="outline" className="rounded-full px-6">
                            <Link href="/explore">Explore</Link>
                        </Button>
                    </div>
                </div>
            </div>
        </MainLayout>
    );
}

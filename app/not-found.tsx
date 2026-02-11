import Link from 'next/link';
import { MainLayout } from '@/components/layout/MainLayout';
import { Button } from '@/components/ui/button';

export default function NotFound() {
    return (
        <MainLayout>
            <div className="min-h-[70vh] flex items-center justify-center px-4">
                <div className="max-w-md w-full text-center space-y-4 bg-card/30 border border-border rounded-2xl p-6 sm:p-8">
                    <div className="mx-auto h-12 w-12 rounded-full bg-primary/10 border border-primary/20 flex items-center justify-center text-primary text-xl font-black">
                        404
                    </div>
                    <h1 className="text-2xl font-black text-foreground">Page not found</h1>
                    <p className="text-sm text-muted-foreground">
                        The page you’re looking for doesn’t exist or has moved.
                    </p>
                    <div className="flex items-center justify-center gap-2">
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

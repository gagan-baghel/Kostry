import { MainLayout } from '@/components/layout/MainLayout';
import { Sparkles } from 'lucide-react';
import { HomeContent } from '@/components/home/HomeContent';

export default function HomePage() {
    return (
        <MainLayout>
            <div className="flex flex-col min-h-screen pb-20 sm:pb-0">
                {/* Sticky Header */}
                <header className="sticky top-0 z-[70] bg-background/80 backdrop-blur-md border-b border-border">
                    <div className="px-3 sm:px-4 py-2 sm:py-4 flex items-center justify-between">
                        <h1 className="text-lg sm:text-xl font-bold text-foreground">Home</h1>
                        <Sparkles className="h-4 w-4 sm:h-5 sm:w-5 text-primary" />
                    </div>

                    {/* Hero Section - Will be shown/hidden by HomeContent based on auth state */}
                </header>

                <HomeContent />
            </div>
        </MainLayout>
    );
}

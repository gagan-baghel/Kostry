import { MainLayout } from '@/components/layout/MainLayout';
import { HomeContent } from '@/components/home/HomeContent';

export default function HomePage() {
    return (
        <MainLayout>
            <div className="flex flex-col min-h-screen pb-20 sm:pb-0">
                <HomeContent />
            </div>
        </MainLayout>
    );
}

'use client';

import { useParams } from 'next/navigation';
import { MainLayout } from '@/components/layout/MainLayout';
import { StoryDetailSkeleton } from '@/components/skeletons/StoryDetailSkeleton';
import { useChapter } from '@/hooks/useChapter';
import { ChapterContent } from '@/components/stories/ChapterContent';
import { ChapterSidebar } from '@/components/stories/ChapterSidebar';
import { ChapterMobileActions } from '@/components/stories/ChapterMobileActions';
import { useAuth } from '@/lib/contexts/AuthContext';

export default function ChapterPage() {
    const params = useParams();
    const storySlug = params.slug as string;
    const chapterSlug = params.chapterSlug as string;
    const { user } = useAuth();

    // Use extracted logic
    const {
        chapter,
        branches,
        loading,
        liked,
        bookmarked,
        fontSize,
        actions
    } = useChapter(storySlug, chapterSlug);

    if (loading) {
        return (
            <MainLayout>
                <StoryDetailSkeleton />
            </MainLayout>
        );
    }

    if (!chapter) {
        return (
            <MainLayout>
                <div className="flex justify-center py-20">
                    <div className="text-white/40">Chapter not found</div>
                </div>
            </MainLayout>
        );
    }

    return (
        <MainLayout
            rightSidebar={
                <ChapterSidebar
                    storyId={storySlug}
                    chapter={chapter}
                    branches={branches}
                    user={user}
                    actions={actions}
                    stats={{ liked, bookmarked }}
                />
            }
        >
            <div className="container mx-auto px-2 sm:px-4 py-4 sm:py-8">
                <ChapterContent
                    chapter={chapter}
                    fontSize={fontSize}
                    storySlug={storySlug}
                    readCount={chapter.stats?.reads || 0}
                    branches={branches}
                    user={user}
                    stats={{
                        likes: chapter.stats?.likes || 0,
                        comments: chapter.stats?.comments || 0,
                        reads: chapter.stats?.reads || 0,
                        liked,
                        bookmarked
                    }}
                    actions={actions}
                />
            </div>

        </MainLayout>
    );
}

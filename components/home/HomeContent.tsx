'use client';

import { useState } from 'react';
import { StoryList } from '@/components/stories/StoryList';
import { HomeTabs } from './HomeTabs';

interface HomeContentProps {
    userLoggedIn: boolean;
}

export function HomeContent({ userLoggedIn }: HomeContentProps) {
    const [activeTab, setActiveTab] = useState<'foryou' | 'following'>('foryou');

    // For You tab maps to 'trending' filter for now
    const currentFilter = activeTab === 'foryou' ? 'trending' : 'following';

    return (
        <>
            <HomeTabs userLoggedIn={userLoggedIn} onTabChange={setActiveTab} />

            {/* Feed */}
            <div className="flex-1">
                <div className="p-3 sm:p-4 border-b border-border">
                    <h2 className="text-base sm:text-lg font-bold text-foreground flex items-center gap-2">
                        {activeTab === 'foryou' ? 'Trending Now' : 'From Authors You Follow'}
                    </h2>
                </div>
                {/* Key change forces re-render when switching tabs */}
                <StoryList key={activeTab} filter={currentFilter} />
            </div>
        </>
    );
}

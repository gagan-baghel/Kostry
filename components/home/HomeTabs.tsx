'use client';

import { useState, useCallback } from 'react';

interface HomeTabsProps {
    userLoggedIn: boolean;
    /** Session check in flight: render Following for the pre-paint hint to show or hide. */
    authPending?: boolean;
    onTabChange: (tab: 'foryou' | 'following') => void;
}

export function HomeTabs({ userLoggedIn, authPending = false, onTabChange }: HomeTabsProps) {
    const [activeTab, setActiveTab] = useState<'foryou' | 'following'>('foryou');

    const handleForYouClick = useCallback(() => {
        setActiveTab('foryou');
        onTabChange('foryou');
    }, [onTabChange]);

    const handleFollowingClick = useCallback(() => {
        setActiveTab('following');
        onTabChange('following');
    }, [onTabChange]);

    return (
        <div className="flex border-b border-border">
            <button
                onClick={handleForYouClick}
                suppressHydrationWarning
                className={`flex-1 px-3 sm:px-4 py-3 sm:py-4 text-sm sm:text-[15px] font-bold transition-colors relative group ${activeTab === 'foryou' ? 'text-foreground' : 'text-muted-foreground hover:bg-card/50'}`}
                aria-label="View For You feed"
            >
                <span>For you</span>
                {activeTab === 'foryou' && (
                    <div className="absolute bottom-0 left-1/2 -translate-x-1/2 w-12 sm:w-14 h-1 bg-primary rounded-full" />
                )}
            </button>
            {(userLoggedIn || authPending) && (
                <button
                    onClick={handleFollowingClick}
                    suppressHydrationWarning
                    className={`flex-1 px-3 sm:px-4 py-3 sm:py-4 text-sm sm:text-[15px] font-bold transition-colors relative group ${activeTab === 'following' ? 'text-foreground' : 'text-muted-foreground hover:bg-card/50'} ${authPending ? 'auth-in' : ''}`}
                    aria-label="View Following feed"
                >
                    Following
                    {activeTab === 'following' && (
                        <div className="absolute bottom-0 left-1/2 -translate-x-1/2 w-12 sm:w-14 h-1 bg-primary rounded-full" />
                    )}
                </button>
            )}
        </div>
    );
}

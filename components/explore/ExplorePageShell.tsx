'use client';

import { useEffect, useState } from 'react';
import dynamic from 'next/dynamic';
import { MainLayout } from '@/components/layout/MainLayout';
import { StoryCardSkeleton } from '@/components/skeletons/StoryCardSkeleton';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { Search, Settings2, X } from 'lucide-react';
import { useDebounce } from '@/hooks/use-debounce';
import { cn } from '@/lib/utils';
import { useAuth } from '@/lib/contexts/AuthContext';
import { useFollow } from '@/lib/contexts/FollowContext';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import Link from 'next/link';

const GENRES = ['All', 'Fantasy', 'Sci-Fi', 'Mystery', 'Romance', 'Horror', 'Adventure', 'Thriller'];
const SORT_OPTIONS = ['Hot', 'New', 'Top'] as const;
const SEARCH_TABS = ['Stories', 'People'] as const;

const StoryList = dynamic(() => import('@/components/stories/StoryList').then(m => ({ default: m.StoryList })), {
    ssr: false,
    loading: () => (
        <div className="space-y-0">
            <StoryCardSkeleton count={3} />
        </div>
    )
});

interface ExplorePageShellProps {
    initialStories?: any[];
    initialCursor?: string | null;
}

export default function ExplorePageShell({ initialStories, initialCursor }: ExplorePageShellProps) {
    const { user } = useAuth();
    const { isFollowing, toggleFollow, setFollowStatus } = useFollow();
    const [selectedGenre, setSelectedGenre] = useState('All');
    const [selectedSort, setSelectedSort] = useState<typeof SORT_OPTIONS[number]>('Hot');
    const [searchQuery, setSearchQuery] = useState('');
    const [searchExpanded, setSearchExpanded] = useState(false);
    const [searchTab, setSearchTab] = useState<typeof SEARCH_TABS[number]>('Stories');
    const [people, setPeople] = useState<any[]>([]);
    const [peopleLoading, setPeopleLoading] = useState(false);
    const [peopleError, setPeopleError] = useState<string | null>(null);
    const debouncedSearch = useDebounce(searchQuery, 500);
    const searchActive = debouncedSearch.trim().length > 0;

    const getSortFilter = () => {
        switch (selectedSort) {
            case 'Hot':
                return 'trending';
            case 'New':
                return 'new';
            case 'Top':
                return 'popular';
            default:
                return 'trending';
        }
    };

    const handleSearchExpand = () => {
        setSearchExpanded(true);
    };

    const handleSearchCollapse = () => {
        setSearchExpanded(false);
        setSearchQuery('');
    };

    useEffect(() => {
        if (!searchActive || searchTab !== 'People') {
            setPeople([]);
            setPeopleError(null);
            return;
        }

        const controller = new AbortController();
        const run = async () => {
            try {
                setPeopleLoading(true);
                setPeopleError(null);
                const params = new URLSearchParams({ q: debouncedSearch.trim(), limit: '10' });
                const response = await fetch(`/api/users/search?${params.toString()}`, {
                    credentials: 'include',
                    signal: controller.signal
                });
                if (!response.ok) throw new Error('Search failed');
                const data = await response.json();
                const list = data.users || [];
                setPeople(list);
                list.forEach((u: any) => setFollowStatus(u._id, u.isFollowing));
            } catch (err: any) {
                if (err?.name === 'AbortError') return;
                setPeopleError('Unable to search users.');
            } finally {
                setPeopleLoading(false);
            }
        };
        run();
        return () => controller.abort();
    }, [debouncedSearch, searchActive, searchTab, setFollowStatus]);

    const shouldUseInitial = !searchActive && selectedSort === 'Hot' && selectedGenre === 'All';
    const storyListKey = `${selectedSort}-${selectedGenre}-${searchActive ? debouncedSearch : ''}`;

    return (
        <MainLayout>
            <div className="flex flex-col min-h-screen pb-20 sm:pb-0">
                <header className="sticky top-0 z-[70] bg-background/80 backdrop-blur-md border-b border-border w-full">
                    <div className="w-full">
                        {/* Mobile Header: Inline title and expandable search */}
                        <div className="flex sm:hidden items-center justify-between gap-2 px-4 h-14">
                            <h1
                                className={cn(
                                    "text-xl font-bold text-foreground transition-all duration-300 ease-in-out",
                                    searchExpanded ? "opacity-0 w-0 -translate-x-4 overflow-hidden" : "opacity-100 w-auto translate-x-0"
                                )}
                            >
                                Explore
                            </h1>

                            <div
                                className={cn(
                                    "flex items-center transition-all duration-300 ease-in-out",
                                    searchExpanded ? "flex-1" : "w-10 justify-end"
                                )}
                            >
                                {!searchExpanded ? (
                                    <Button
                                        variant="ghost"
                                        size="icon"
                                        className="rounded-full h-10 w-10 flex-shrink-0"
                                        onClick={handleSearchExpand}
                                        aria-label="Open search"
                                    >
                                        <Search className="h-5 w-5" />
                                    </Button>
                                ) : (
                                    <div className="flex items-center gap-2 w-full animate-in fade-in slide-in-from-right-4 duration-300">
                                        <div className="relative flex-1">
                                            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                                            <Input
                                                type="text"
                                                placeholder="Search stories..."
                                                value={searchQuery}
                                                onChange={(e) => setSearchQuery(e.target.value)}
                                                className="pl-10 pr-3 bg-card border-none rounded-full h-10 w-full focus-visible:ring-1 focus-visible:ring-primary/50 text-base"
                                                autoFocus
                                            />
                                        </div>
                                        <Button
                                            variant="ghost"
                                            size="icon"
                                            className="rounded-full h-10 w-10 flex-shrink-0"
                                            onClick={handleSearchCollapse}
                                            aria-label="Close search"
                                        >
                                            <X className="h-5 w-5" />
                                        </Button>
                                    </div>
                                )}
                            </div>
                        </div>

                        {/* Desktop Header: Original layout */}
                        <div className="hidden sm:flex flex-col px-4 py-3 space-y-4">
                            <div className="flex items-center justify-between">
                                <h1 className="text-xl font-bold text-foreground">Explore</h1>
                                <Button variant="ghost" size="icon" className="rounded-full h-10 w-10">
                                    <Settings2 className="h-5 w-5" />
                                </Button>
                            </div>

                            <div className="relative">
                                <Search className="absolute left-4 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                                <Input
                                    type="text"
                                    placeholder="Search Kostry"
                                    value={searchQuery}
                                    onChange={(e) => setSearchQuery(e.target.value)}
                                    className="pl-12 bg-card border-none rounded-full h-11 focus-visible:ring-primary text-base text-foreground placeholder:text-muted-foreground"
                                />
                            </div>
                        </div>
                    </div>

                    {/* Filter Tabs */}
                    {!searchActive && (
                        <div className="flex border-b border-border overflow-x-auto no-scrollbar">
                            {SORT_OPTIONS.map((option) => (
                                <button
                                    key={option}
                                    onClick={() => setSelectedSort(option)}
                                    className="flex-1 px-3 sm:px-4 py-3 sm:py-4 text-sm sm:text-[15px] font-bold transition-colors relative group min-w-[80px]"
                                >
                                    <span className={selectedSort === option ? 'text-foreground' : 'text-muted-foreground group-hover:text-foreground'}>
                                        {option}
                                    </span>
                                    {selectedSort === option && (
                                        <div className="absolute bottom-0 left-1/2 -translate-x-1/2 w-12 sm:w-14 h-1 bg-primary rounded-full" />
                                    )}
                                </button>
                            ))}
                        </div>
                    )}

                    {searchActive && (
                        <div className="flex border-b border-border overflow-x-auto no-scrollbar">
                            {SEARCH_TABS.map((option) => (
                                <button
                                    key={option}
                                    onClick={() => setSearchTab(option)}
                                    className="flex-1 px-3 sm:px-4 py-3 sm:py-4 text-sm sm:text-[15px] font-bold transition-colors relative group min-w-[80px]"
                                >
                                    <span className={searchTab === option ? 'text-foreground' : 'text-muted-foreground group-hover:text-foreground'}>
                                        {option}
                                    </span>
                                    {searchTab === option && (
                                        <div className="absolute bottom-0 left-1/2 -translate-x-1/2 w-12 sm:w-14 h-1 bg-primary rounded-full" />
                                    )}
                                </button>
                            ))}
                        </div>
                    )}

                    {/* Genre Filters - Chip style */}
                    {!searchActive && (
                        <div className="flex gap-1.5 sm:gap-2 p-2 sm:p-3 overflow-x-auto no-scrollbar bg-background">
                            {GENRES.map((genre) => (
                                <Button
                                    key={genre}
                                    variant={selectedGenre === genre ? 'default' : 'outline'}
                                    size="sm"
                                    onClick={() => setSelectedGenre(genre)}
                                    className={
                                        selectedGenre === genre
                                            ? 'bg-foreground text-background hover:bg-foreground/90 rounded-full border-none text-xs sm:text-sm h-7 sm:h-8 px-3 sm:px-4 whitespace-nowrap'
                                            : 'bg-transparent text-foreground border-border hover:!bg-white hover:!text-black hover:!border-white rounded-full text-xs sm:text-sm h-7 sm:h-8 px-3 sm:px-4 whitespace-nowrap transition-colors'
                                    }
                                >
                                    {genre}
                                </Button>
                            ))}
                        </div>
                    )}
                </header>

                {/* Feed */}
                <div className="flex-1">
                    {(!searchActive || searchTab === 'Stories') && (
                        <StoryList
                            key={storyListKey}
                            filter={getSortFilter()}
                            genre={selectedGenre === 'All' ? undefined : selectedGenre}
                            search={debouncedSearch}
                            initialStories={shouldUseInitial ? initialStories : undefined}
                            initialCursor={shouldUseInitial ? initialCursor || null : null}
                            initialHasMore={shouldUseInitial ? Boolean(initialCursor) : undefined}
                        />
                    )}

                    {searchActive && searchTab === 'People' && (
                        <div className="p-4 space-y-3">
                            {peopleLoading && (
                                <div className="text-sm text-muted-foreground">Searching...</div>
                            )}
                            {peopleError && (
                                <div className="text-sm text-destructive">{peopleError}</div>
                            )}
                            {!peopleLoading && !peopleError && people.length === 0 && (
                                <div className="text-sm text-muted-foreground">No users found.</div>
                            )}
                            {people.map((u: any) => (
                                <div key={u._id} className="flex items-center justify-between">
                                    <Link href={`/profile/${u.username}`} className="flex items-center gap-3 flex-1 min-w-0">
                                        <Avatar className="h-9 w-9 bg-primary/20 flex-shrink-0">
                                            <AvatarImage src={u.avatar} />
                                            <AvatarFallback className="bg-primary/20 text-primary font-semibold">
                                                {(u.displayName || u.username || '?').charAt(0).toUpperCase()}
                                            </AvatarFallback>
                                        </Avatar>
                                        <div className="min-w-0">
                                            <p className="text-sm font-semibold text-foreground truncate">{u.displayName}</p>
                                            <p className="text-xs text-muted-foreground truncate">@{u.username}</p>
                                        </div>
                                    </Link>
                                    {user && (
                                        <Button
                                            size="sm"
                                            variant={isFollowing(u._id) ? 'outline' : 'default'}
                                            onClick={() => toggleFollow(u._id, u.username)}
                                            className={
                                                isFollowing(u._id)
                                                    ? 'text-foreground border-border hover:bg-card/80'
                                                    : 'bg-primary text-primary-foreground hover:bg-primary/90'
                                            }
                                        >
                                            {isFollowing(u._id) ? 'Following' : 'Follow'}
                                        </Button>
                                    )}
                                </div>
                            ))}
                        </div>
                    )}
                </div>
            </div>
        </MainLayout>
    );
}

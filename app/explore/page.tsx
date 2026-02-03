'use client';

import { useState } from 'react';
import dynamic from 'next/dynamic';
import { MainLayout } from '@/components/layout/MainLayout';
import { StoryCardSkeleton } from '@/components/skeletons/StoryCardSkeleton';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { Search, Settings2, X } from 'lucide-react';
import { useDebounce } from '@/hooks/use-debounce';
import { cn } from '@/lib/utils';

const GENRES = ['All', 'Fantasy', 'Sci-Fi', 'Mystery', 'Romance', 'Horror', 'Adventure', 'Thriller'];
const SORT_OPTIONS = ['Hot', 'New', 'Top'] as const;

const StoryList = dynamic(() => import('@/components/stories/StoryList').then(m => ({ default: m.StoryList })), {
    ssr: false,
    loading: () => (
        <div className="space-y-0">
            <StoryCardSkeleton count={3} />
        </div>
    )
});

export default function ExplorePage() {
    const [selectedGenre, setSelectedGenre] = useState('All');
    const [selectedSort, setSelectedSort] = useState<typeof SORT_OPTIONS[number]>('Hot');
    const [searchQuery, setSearchQuery] = useState('');
    const [searchExpanded, setSearchExpanded] = useState(false);
    const debouncedSearch = useDebounce(searchQuery, 500);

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

                    {/* Genre Filters - Chip style */}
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
                </header>

                {/* Feed */}
                <div className="flex-1">
                    <StoryList
                        filter={getSortFilter()}
                        genre={selectedGenre === 'All' ? undefined : selectedGenre}
                        search={debouncedSearch}
                    />
                </div>
            </div>
        </MainLayout>
    );
}

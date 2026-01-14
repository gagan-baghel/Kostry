'use client';

import { useState } from 'react';
import { MainLayout } from '@/components/layout/MainLayout';
import { StoryList } from '@/components/stories/StoryList';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { Search, Settings2 } from 'lucide-react';
import { useDebounce } from '@/hooks/use-debounce';

const GENRES = ['All', 'Fantasy', 'Sci-Fi', 'Mystery', 'Romance', 'Horror', 'Adventure', 'Thriller'];
const SORT_OPTIONS = ['Hot', 'New', 'Top'] as const;

export default function ExplorePage() {
    const [selectedGenre, setSelectedGenre] = useState('All');
    const [selectedSort, setSelectedSort] = useState<typeof SORT_OPTIONS[number]>('Hot');
    const [searchQuery, setSearchQuery] = useState('');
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

    return (
        <MainLayout>
            <div className="flex flex-col min-h-screen">
                {/* Sticky Header */}
                <header className="sticky top-0 z-30 bg-background/80 backdrop-blur-md border-b border-border">
                    <div className="px-4 py-3 space-y-3">
                        <div className="flex items-center justify-between">
                            <h1 className="text-xl font-bold text-foreground">Explore</h1>
                            <Button variant="ghost" size="icon" className="rounded-full">
                                <Settings2 className="h-5 w-5" />
                            </Button>
                        </div>

                        {/* Search Bar */}
                        <div className="relative">
                            <Search className="absolute left-4 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                            <Input
                                type="text"
                                placeholder="Search Kostry"
                                value={searchQuery}
                                onChange={(e) => setSearchQuery(e.target.value)}
                                className="pl-12 bg-card border-none rounded-full h-11 focus-visible:ring-primary text-foreground placeholder:text-muted-foreground"
                            />
                        </div>
                    </div>

                    {/* Filter Tabs */}
                    <div className="flex border-b border-border overflow-x-auto no-scrollbar">
                        {SORT_OPTIONS.map((option) => (
                            <button
                                key={option}
                                onClick={() => setSelectedSort(option)}
                                className="flex-1 px-4 py-4 text-[15px] font-bold transition-colors relative group"
                            >
                                <span className={selectedSort === option ? 'text-foreground' : 'text-muted-foreground group-hover:text-foreground'}>
                                    {option}
                                </span>
                                {selectedSort === option && (
                                    <div className="absolute bottom-0 left-1/2 -translate-x-1/2 w-14 h-1 bg-primary rounded-full" />
                                )}
                            </button>
                        ))}
                    </div>

                    {/* Genre Filters - Chip style */}
                    <div className="flex gap-2 p-3 overflow-x-auto no-scrollbar bg-background">
                        {GENRES.map((genre) => (
                            <Button
                                key={genre}
                                variant={selectedGenre === genre ? 'default' : 'outline'}
                                size="sm"
                                onClick={() => setSelectedGenre(genre)}
                                className={
                                    selectedGenre === genre
                                        ? 'bg-foreground text-background hover:bg-foreground/90 rounded-full border-none'
                                        : 'bg-transparent text-foreground border-border hover:bg-card rounded-full'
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

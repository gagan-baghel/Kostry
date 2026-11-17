'use client';

import { useEffect, useState } from 'react';
import { MainLayout } from '@/components/layout/MainLayout';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { Search, Settings2, X } from 'lucide-react';
import { useDebounce } from '@/hooks/use-debounce';
import { useIsMobile } from '@/hooks/use-is-mobile';
import { cn } from '@/lib/utils';
import { useFollowActions, useIsFollowing } from '@/lib/contexts/FollowContext';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import Link from 'next/link';
import { StoryList } from '@/components/stories/StoryList';
import { Story } from '@/lib/types';
import { Glide, TAB_UNDERLINE } from '@/components/motion/client';
import { apiFetch, isAbortError } from '@/lib/client/api';
import { AuthSwitch } from '@/components/auth/AuthSwitch';

const GENRES = ['All', 'Fantasy', 'Sci-Fi', 'Mystery', 'Romance', 'Horror', 'Adventure', 'Thriller'];
const SORT_OPTIONS = ['Hot', 'New', 'Top'] as const;
const SEARCH_TABS = ['Stories', 'People'] as const;

// Static, not next/dynamic: the list is the page. Lazy-loading it delayed
// hydration, and a context update landing first made React replace the
// server-rendered cards with the loading skeleton, then bring them back.

interface ExploreClientProps {
    initialStories?: Story[];
    initialCursor?: string | null;
}

export default function ExploreClient({ initialStories, initialCursor }: ExploreClientProps) {
    const { toggleFollow, setFollowStatus } = useFollowActions();
    const [selectedGenre, setSelectedGenre] = useState('All');
    const [selectedSort, setSelectedSort] = useState<(typeof SORT_OPTIONS)[number]>('Hot');
    const [searchQuery, setSearchQuery] = useState('');
    const [searchExpanded, setSearchExpanded] = useState(false);
    const [searchTab, setSearchTab] = useState<(typeof SEARCH_TABS)[number]>('Stories');
    const [people, setPeople] = useState<PersonResult[]>([]);
    const [peopleLoading, setPeopleLoading] = useState(false);
    const [peopleError, setPeopleError] = useState<string | null>(null);
    const isMobile = useIsMobile();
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
                const data = await apiFetch<{ users?: PersonResult[] }>(`/api/users/search?${params.toString()}`, {
                    signal: controller.signal,
                });
                const list = data.users || [];
                setPeople(list);
                list.forEach((u) => setFollowStatus(u._id, u.isFollowing));
            } catch (err) {
                if (isAbortError(err)) return;
                setPeopleError('Unable to search users.');
            } finally {
                setPeopleLoading(false);
            }
        };
        run();
        return () => controller.abort();
    }, [debouncedSearch, searchActive, searchTab, setFollowStatus]);

    return (
        <MainLayout>
            <div className="flex flex-col min-h-screen pb-20 sm:pb-0">
                <header className="sticky top-0 z-[70] bg-background/80 backdrop-blur-md border-b border-border w-full">
                    <div className="w-full">
                        {/* Mobile Header: Inline title and expandable search */}
                        <div className="flex sm:hidden items-center justify-between gap-2 px-4 h-14">
                            <h1
                                className={cn(
                                    'text-xl font-bold text-foreground transition-all duration-300 ease-in-out',
                                    searchExpanded
                                        ? 'opacity-0 w-0 -translate-x-4 overflow-hidden'
                                        : 'opacity-100 w-auto translate-x-0',
                                )}
                            >
                                Explore
                            </h1>

                            <div
                                className={cn(
                                    'flex items-center transition-all duration-300 ease-in-out',
                                    searchExpanded ? 'flex-1' : 'w-10 justify-end',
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
                                <Button
                                    variant="ghost"
                                    size="icon"
                                    className="rounded-full h-10 w-10"
                                    aria-label="Explore settings"
                                >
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
                                    <span
                                        className={
                                            selectedSort === option
                                                ? 'text-foreground'
                                                : 'text-muted-foreground group-hover:text-foreground'
                                        }
                                    >
                                        {option}
                                    </span>
                                    {selectedSort === option && (
                                        <Glide group="explore-sort" stretch className={TAB_UNDERLINE} />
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
                                    <span
                                        className={
                                            searchTab === option
                                                ? 'text-foreground'
                                                : 'text-muted-foreground group-hover:text-foreground'
                                        }
                                    >
                                        {option}
                                    </span>
                                    {searchTab === option && (
                                        <Glide group="explore-search" stretch className={TAB_UNDERLINE} />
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
                                            ? 'animate-boing bg-foreground text-background hover:bg-foreground/90 rounded-full border-none text-xs sm:text-sm h-7 sm:h-8 px-3 sm:px-4 whitespace-nowrap'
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
                            filter={getSortFilter()}
                            genre={searchActive || selectedGenre === 'All' ? undefined : selectedGenre}
                            search={debouncedSearch}
                            limit={isMobile ? 6 : 10}
                            initialStories={!searchActive ? initialStories : undefined}
                            initialCursor={!searchActive ? initialCursor : null}
                        />
                    )}

                    {searchActive && searchTab === 'People' && (
                        <div className="p-4 space-y-3">
                            {peopleLoading && <div className="text-sm text-muted-foreground">Searching...</div>}
                            {peopleError && <div className="text-sm text-destructive">{peopleError}</div>}
                            {!peopleLoading && !peopleError && people.length === 0 && (
                                <div className="text-sm text-muted-foreground">No users found.</div>
                            )}
                            {people.map((u) => (
                                <PersonRow key={u._id} user={u} onToggle={toggleFollow} />
                            ))}
                        </div>
                    )}
                </div>
            </div>
        </MainLayout>
    );
}

/** A row of /api/users/search. */
type PersonResult = {
    _id: string;
    username: string;
    displayName: string;
    avatar?: string | null;
    isFollowing: boolean;
};

function PersonRow({
    user,
    onToggle,
}: {
    user: PersonResult;
    onToggle: (userId: string, username: string) => Promise<boolean>;
}) {
    const isFollowing = useIsFollowing(user._id);
    return (
        <div className="flex items-center justify-between">
            <Link href={`/profile/${user.username}`} className="flex items-center gap-3 flex-1 min-w-0">
                <Avatar className="h-9 w-9 bg-primary/20 flex-shrink-0">
                    <AvatarImage src={user.avatar ?? undefined} />
                    <AvatarFallback className="bg-primary/20 text-primary font-semibold">
                        {(user.displayName || user.username || '?').charAt(0).toUpperCase()}
                    </AvatarFallback>
                </Avatar>
                <div className="min-w-0">
                    <p className="text-sm font-semibold text-foreground truncate">{user.displayName}</p>
                    <p className="text-xs text-muted-foreground truncate">@{user.username}</p>
                </div>
            </Link>
            <AuthSwitch
                signedIn={
                    <Button
                        size="sm"
                        variant={isFollowing ? 'outline' : 'default'}
                        onClick={() => onToggle(user._id, user.username)}
                        className={
                            isFollowing
                                ? 'text-foreground border-border hover:bg-card/80'
                                : 'bg-primary text-primary-foreground hover:bg-primary/90'
                        }
                    >
                        {isFollowing ? 'Following' : 'Follow'}
                    </Button>
                }
                signedOut={null}
            />
        </div>
    );
}

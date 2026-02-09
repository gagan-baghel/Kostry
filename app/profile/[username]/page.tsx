'use client';

import { useState, useEffect, useRef, useMemo } from 'react';
import { useParams } from 'next/navigation';
import { MainLayout } from '@/components/layout/MainLayout';
import { MobileMenuButton } from '@/components/layout/MobileMenu';
import { Button } from '@/components/ui/button';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { StoryCard } from '@/components/stories/StoryCard';
import { ContributionCard } from '@/components/profile/ContributionCard';
import { UserListModal } from '@/components/profile/UserListModal';
import { ProfileHeaderSkeleton } from '@/components/skeletons/ProfileHeaderSkeleton';
import { cn } from '@/lib/utils';
import {
    Calendar,
    User as UserIcon,
    MapPin,
    Link as LinkIcon,
    ArrowLeft
} from 'lucide-react';
import { useAuth } from '@/lib/contexts/AuthContext';
import { useFollow } from '@/lib/contexts/FollowContext';
import Link from 'next/link';
import { useRouter } from 'next/navigation';

export const dynamic = 'force-dynamic';

interface UserProfile {
    _id: string;
    username: string;
    displayName: string;
    email: string;
    role: string;
    age?: number;
    bio?: string;
    avatar?: string;
    location?: string;
    website?: string;
    achievements: string[];
    stats: {
        storiesCreated: number;
        chaptersWritten: number;
        totalLikes: number;
        totalReads: number;
        branchesCreated: number;
        canonicalContributions: number;
    };
    socialStats: {
        followers: number;
        following: number;
    };
    createdAt: string;
    isFollowing?: boolean;
}

interface Contribution {
    _id: string;
    chapterNumber: string;
    title: string;
    slug?: string;
    branchType: 'canonical' | 'fanfiction' | 'pending' | 'rejected';
    parentChapter?: {
        chapterNumber: string;
        title: string;
        slug?: string;
    };
    rejectionMetadata?: {
        rejectedAt: string;
        rejectedBy: {
            username: string;
            displayName: string;
        };
        reason?: string;
    };
    createdAt: string;
    story: {
        _id: string;
        title: string;
        description: string;
        genre: string;
        tags?: string[];
        stats: {
            totalChapters: number;
            totalBranches: number;
            totalReads: number;
            totalLikes: number;
        };
        slug?: string;
    } | null;
}

interface Story {
    _id: string;
    title: string;
    description: string;
    genre: string;
    tags?: string[];
    author: {
        username: string;
        displayName: string;
    };
    stats: {
        totalChapters: number;
        totalBranches: number;
        totalReads: number;
        totalLikes: number;
    };
    createdAt: string;
}

export default function ProfilePage() {
    const params = useParams();
    const router = useRouter();
    const username = params.username as string;
    const { user: currentUser } = useAuth();
    const { isFollowing, toggleFollow, setFollowStatus, subscribeToFollowChanges } = useFollow();

    const [profile, setProfile] = useState<UserProfile | null>(null);
    const [stories, setStories] = useState<Story[]>([]);
    const [contributions, setContributions] = useState<Contribution[]>([]);
    const [publishedWorks, setPublishedWorks] = useState<Contribution[]>([]);
    const [loading, setLoading] = useState(true);
    const [storiesLoading, setStoriesLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);
    const [activeTab, setActiveTab] = useState('stories');

    const [modalOpen, setModalOpen] = useState(false);
    const [modalTitle, setModalTitle] = useState('');
    const [modalUsers, setModalUsers] = useState<any[]>([]);
    const [modalLoading, setModalLoading] = useState(false);

    const requestIdRef = useRef(0);

    const decodedUsername = decodeURIComponent(username);
    const isOwnProfile =
        currentUser?.username?.toLowerCase() === decodedUsername?.toLowerCase();

    useEffect(() => {
        const requestId = ++requestIdRef.current;
        let cancelled = false;

        const fetchBaseData = async () => {
            try {
                setLoading(true);
                setStoriesLoading(true);
                setError(null);

                const profilePromise = fetch(`/api/users/${username}`, { credentials: 'include' });
                const storiesPromise = fetch(`/api/stories?author=${username}`);

                const profileRes = await profilePromise;

                if (cancelled || requestId !== requestIdRef.current) return;

                if (!profileRes.ok) {
                    throw new Error('Failed to load profile');
                }

                const profileData = await profileRes.json();
                setProfile(profileData.user);

                if (profileData.user?._id) {
                    setFollowStatus(
                        profileData.user._id,
                        profileData.user.isFollowing || false
                    );
                }

                setLoading(false);

                try {
                    const storiesRes = await storiesPromise;
                    if (cancelled || requestId !== requestIdRef.current) return;
                    if (storiesRes.ok) {
                        const data = await storiesRes.json();
                        setStories(data.stories || []);
                    } else {
                        setStories([]);
                    }
                } catch {
                    if (!cancelled && requestId === requestIdRef.current) {
                        setStories([]);
                    }
                } finally {
                    if (!cancelled && requestId === requestIdRef.current) {
                        setStoriesLoading(false);
                    }
                }
            } catch (err: any) {
                if (cancelled) return;
                try {
                    const meRes = await fetch('/api/auth/me', { credentials: 'include' });
                    if (meRes.ok) {
                        const meData = await meRes.json();
                        const nextUsername = meData?.user?.username;
                        if (nextUsername && nextUsername.toLowerCase() !== decodedUsername.toLowerCase()) {
                            router.replace(`/profile/${encodeURIComponent(nextUsername)}`);
                            return;
                        }
                    }
                } catch {
                    // ignore fallback errors
                }

                console.error('Profile load error:', err);
                setError('Failed to load profile');
                setProfile(null);
            } finally {
                if (!cancelled && requestId === requestIdRef.current) {
                    setLoading(false);
                    setStoriesLoading(false);
                }
            }
        };

        fetchBaseData();

        return () => {
            cancelled = true;
        };
    }, [username, setFollowStatus]);

    useEffect(() => {
        if (!profile) return;
        if (activeTab === 'contributions' && contributions.length === 0) {
            fetch(`/api/users/${username}/contributions`)
                .then(res => res.ok ? res.json() : null)
                .then(data => {
                    if (data?.contributions) {
                        setContributions(data.contributions);
                    }
                })
                .catch(() => null);
        }
        if (activeTab === 'published' && publishedWorks.length === 0) {
            fetch(`/api/users/${username}/published-works`)
                .then(res => res.ok ? res.json() : null)
                .then(data => {
                    if (data?.publishedWorks) {
                        setPublishedWorks(data.publishedWorks);
                    }
                })
                .catch(() => null);
        }
    }, [activeTab, profile, username, contributions.length, publishedWorks.length]);

    useEffect(() => {
        const unsubscribe = subscribeToFollowChanges((data) => {
            if (!profile) return;

            if (data.userId === profile._id && typeof data.followersCount === 'number') {
                setProfile((prev) =>
                    prev
                        ? {
                            ...prev,
                            socialStats: {
                                ...prev.socialStats,
                                followers: data.followersCount!
                            }
                        }
                        : null
                );
            }
            if (typeof data.followingCount === 'number' && currentUser) {
                setProfile((prev) =>
                    prev
                        ? {
                            ...prev,
                            socialStats: {
                                ...prev.socialStats,
                                following: isOwnProfile ? data.followingCount! : prev.socialStats.following
                            }
                        }
                        : null
                );
            }
        });

        return unsubscribe;
    }, [subscribeToFollowChanges, profile, currentUser, isOwnProfile]);

    const handleFollow = async () => {
        if (!currentUser || !profile) return;

        try {
            await toggleFollow(profile._id, username);
        } catch (error) {
            console.error('Follow error:', error);
        }
    };

    const openFollowList = async (type: 'followers' | 'following') => {
        setModalOpen(true);
        setModalTitle(type === 'followers' ? 'Followers' : 'Following');
        setModalLoading(true);
        setModalUsers([]);

        try {
            const response = await fetch(`/api/users/${username}/${type}`, {
                credentials: 'include'
            });

            if (response.ok) {
                const data = await response.json();
                const userList = data[type] || [];
                setModalUsers(userList);

                userList.forEach((user: any) => {
                    if (typeof user.isFollowing === 'boolean') {
                        setFollowStatus(user._id, user.isFollowing);
                    }
                });
            }
        } catch (error) {
            console.error(`Failed to fetch ${type}:`, error);
        } finally {
            setModalLoading(false);
        }
    };

    const storyCards = useMemo(() => {
        if (stories.length === 0) return null;
        return stories.map((story) => (
            <StoryCard key={story._id} story={story} variant="profile" />
        ));
    }, [stories]);

    const contributionCards = useMemo(() => {
        if (contributions.length === 0) return null;
        return contributions.map((contribution) => (
            <ContributionCard key={contribution._id} contribution={contribution} />
        ));
    }, [contributions]);

    const publishedCards = useMemo(() => {
        if (publishedWorks.length === 0) return null;
        return publishedWorks.map((work) => (
            <ContributionCard key={work._id} contribution={work} />
        ));
    }, [publishedWorks]);

    if (loading) {
        return (
            <MainLayout>
                <ProfileHeaderSkeleton />
            </MainLayout>
        );
    }

    if (error || !profile) {
        return (
            <MainLayout>
                <div className="p-8 text-center space-y-4">
                    <h1 className="text-2xl font-bold text-foreground">
                        {error || 'User not found'}
                    </h1>
                    <Button asChild variant="outline" className="border-border">
                        <Link href="/explore">Explore Stories</Link>
                    </Button>
                </div>
            </MainLayout>
        );
    }

    return (
        <MainLayout>
            <div className="flex flex-col min-h-screen pb-20 sm:pb-0">
                {/* Sticky Header with Menu/Back Button */}
                <header className="sticky top-0 z-[70] bg-background/80 backdrop-blur-md border-b border-border flex items-center justify-between px-3 sm:px-4 py-2 gap-2">
                    {/* Back Button - desktop */}
                    <Button
                        variant="ghost"
                        size="icon"
                        className="hidden sm:flex rounded-full h-8 w-8 sm:h-9 sm:w-9"
                        onClick={() => router.back()}
                        aria-label="Go back"
                    >
                        <ArrowLeft className="h-4 w-4 sm:h-5 sm:w-5" />
                    </Button>

                    <div className="flex-1">
                        <h1 className="text-base sm:text-lg font-bold text-foreground leading-tight">{profile.displayName}</h1>
                        <p className="text-[10px] sm:text-xs text-muted-foreground">{stories.length} stories</p>
                    </div>

                    {/* Mobile Menu - only for own profile */}
                    {isOwnProfile ? (
                        <div className="sm:hidden">
                            <MobileMenuButton />
                        </div>
                    ) : (
                        <Button
                            variant="ghost"
                            size="icon"
                            className="sm:hidden rounded-full h-8 w-8"
                            onClick={() => router.back()}
                            aria-label="Go back"
                        >
                            <ArrowLeft className="h-4 w-4" />
                        </Button>
                    )}
                </header>

                {/* Profile Header */}
                <div className="px-3 sm:px-4 pt-2.5 sm:pt-4 pb-2 sm:pb-3">
                    <div className="flex items-start justify-between gap-2">
                        <div className="flex items-start gap-3 min-w-0">
                            <Avatar className="h-11 w-11 sm:h-16 sm:w-16 border border-border shrink-0">
                                <AvatarImage src={profile.avatar} />
                                <AvatarFallback className="bg-primary/10 text-primary font-black text-base sm:text-2xl">
                                    {(profile.displayName || profile.username || '?').charAt(0).toUpperCase()}
                                </AvatarFallback>
                            </Avatar>
                            <div className="min-w-0">
                                <h2 className="text-base sm:text-xl font-black text-foreground truncate">{profile.displayName || profile.username}</h2>
                                <p className="text-xs sm:text-[15px] text-muted-foreground">@{profile.username}</p>
                            </div>
                        </div>
                        <div className="pt-0.5">
                            {isOwnProfile ? (
                                <Button asChild variant="outline" className="rounded-full font-bold border-border text-foreground hover:bg-card/60 hover:text-foreground h-8 px-3 text-xs sm:h-9 sm:px-4 sm:text-sm">
                                    <Link href="/settings/profile">
                                        Edit profile
                                    </Link>
                                </Button>
                            ) : (
                                <Button
                                    onClick={handleFollow}
                                    disabled={!currentUser}
                                    className={cn(
                                        "rounded-full font-bold px-3 h-8 text-xs sm:h-9 sm:px-4 sm:text-sm",
                                        isFollowing(profile._id) ? "bg-background border border-border text-foreground hover:border-destructive hover:text-destructive hover:bg-destructive/5" : "bg-foreground text-background hover:bg-foreground/90"
                                    )}
                                >
                                    {!currentUser ? 'Login' : isFollowing(profile._id) ? 'Following' : 'Follow'}
                                </Button>
                            )}
                        </div>
                    </div>

                    {/* Profile Info */}
                    <div className="mt-2 space-y-1.5 sm:space-y-3">
                        <div>
                            {profile.bio && (
                                <p className="text-sm sm:text-[15px] text-foreground/90 leading-tight">{profile.bio}</p>
                            )}
                        </div>

                        <div className="flex flex-wrap gap-x-3 gap-y-1 text-xs sm:text-[15px] text-muted-foreground">
                            {profile.location && (
                                <div className="flex items-center gap-1">
                                    <MapPin className="h-4 w-4" />
                                    <span>{profile.location}</span>
                                </div>
                            )}
                            {typeof profile.age === 'number' && (
                                <div className="flex items-center gap-1">
                                    <UserIcon className="h-4 w-4" />
                                    <span>Age {profile.age}</span>
                                </div>
                            )}
                            {profile.website && (
                                <a href={profile.website} target="_blank" rel="noopener noreferrer" className="flex items-center gap-1 text-primary hover:underline">
                                    <LinkIcon className="h-4 w-4" />
                                    <span>{profile.website.replace(/^https?:\/\//, '')}</span>
                                </a>
                            )}
                            <div className="flex items-center gap-1">
                                <Calendar className="h-4 w-4" />
                                <span>Joined {new Date(profile.createdAt).toLocaleDateString('en-US', { month: 'long', year: 'numeric' })}</span>
                            </div>
                        </div>

                        <div className="flex gap-4 text-xs sm:text-[15px]">
                            <button onClick={() => openFollowList('following')} className="hover:underline">
                                <span className="font-bold text-foreground">{profile.socialStats.following}</span>
                                <span className="text-muted-foreground ml-1">Following</span>
                            </button>
                            <button onClick={() => openFollowList('followers')} className="hover:underline">
                                <span className="font-bold text-foreground">{profile.socialStats.followers}</span>
                                <span className="text-muted-foreground ml-1">Followers</span>
                            </button>
                        </div>
                    </div>
                </div>

                {/* Tabs */}
                <Tabs value={activeTab} onValueChange={setActiveTab} className="mt-1 w-full">
                    <TabsList className="bg-transparent border-b border-border w-full justify-start h-auto p-0 rounded-none overflow-x-auto no-scrollbar">
                        {(isOwnProfile ? ['stories', 'contributions', 'activity'] : ['stories', 'published', 'activity']).map(tab => (
                            <TabsTrigger
                                key={tab}
                                value={tab}
                                className="flex-1 px-3 py-3 text-[13px] sm:text-[15px] font-bold capitalize transition-colors relative group data-[state=active]:bg-transparent data-[state=active]:text-foreground text-muted-foreground hover:bg-card/50"
                            >
                                <span>{tab === 'published' ? 'Published Works' : tab}</span>
                                {activeTab === tab && (
                                    <div className="absolute bottom-0 left-1/2 -translate-x-1/2 w-12 h-0.5 bg-primary rounded-full" />
                                )}
                            </TabsTrigger>
                        ))}
                    </TabsList>

                    <TabsContent value="stories" className="m-0 border-none">
                        {storiesLoading ? (
                            <div className="py-12 text-center text-muted-foreground">Loading stories...</div>
                        ) : storyCards ? (
                            storyCards
                        ) : (
                            <div className="py-12 text-center text-muted-foreground">No stories written yet</div>
                        )}
                    </TabsContent>

                    <TabsContent value="contributions" className="m-0 border-none">
                        {contributionCards ? (
                            <div className="divide-y divide-border">
                                {contributionCards}
                            </div>
                        ) : (
                            <div className="py-12 text-center text-muted-foreground">No contributions yet</div>
                        )}
                    </TabsContent>

                    <TabsContent value="published" className="m-0 border-none">
                        {publishedCards ? (
                            <div className="divide-y divide-border">
                                {publishedCards}
                            </div>
                        ) : (
                            <div className="py-12 text-center text-muted-foreground">No published works yet</div>
                        )}
                    </TabsContent>

                    <TabsContent value="activity" className="m-0 border-none">
                        <div className="py-12 text-center text-muted-foreground">No recent activity</div>
                    </TabsContent>
                </Tabs>
            </div>

            <UserListModal
                isOpen={modalOpen}
                onClose={() => setModalOpen(false)}
                title={modalTitle}
                users={modalUsers}
                loading={modalLoading}
            />

        </MainLayout>
    );
}

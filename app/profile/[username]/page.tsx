'use client';

import { useState, useEffect } from 'react';
import { useParams } from 'next/navigation';
import { MainLayout } from '@/components/layout/MainLayout';
import { MobileMenuButton } from '@/components/layout/MobileMenu';
import { Button } from '@/components/ui/button';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { StoryCard } from '@/components/stories/StoryCard';
import { ContributionCard } from '@/components/profile/ContributionCard';
import { UserListModal } from '@/components/profile/UserListModal';
import { ProfileHeaderSkeleton } from '@/components/skeletons/ProfileHeaderSkeleton';
import { StoryCardSkeleton } from '@/components/skeletons/StoryCardSkeleton';
import { cn } from '@/lib/utils';
import {
    User,
    BookOpen,
    GitBranch,
    Heart,
    Calendar,
    MapPin,
    Link as LinkIcon,
    Settings,
    Crown,
    Sparkles,
    ArrowLeft
} from 'lucide-react';
import { useAuth } from '@/lib/contexts/AuthContext';
import { useFollow } from '@/lib/contexts/FollowContext';
import Link from 'next/link';
import { useRouter } from 'next/navigation';

// Force dynamic rendering to prevent build-time prerendering
export const dynamic = 'force-dynamic';

interface UserProfile {
    _id: string;
    username: string;
    displayName: string;
    email: string;
    role: string;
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
    followers?: string[];
    following?: string[];
    isFollowing?: boolean;
}

interface BookmarkItem {
    _id: string;
    targetType: 'Story' | 'Chapter';
    target: any;
    createdAt: string;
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

const ACHIEVEMENT_ICONS: Record<string, { icon: any; color: string; label: string }> = {
    'first_story': { icon: BookOpen, color: 'text-blue-400', label: 'First Story' },
    'first_branch': { icon: GitBranch, color: 'text-lime-400', label: 'First Branch' },
    'canon_contributor': { icon: Crown, color: 'text-amber-500', label: 'Canon Contributor' },
    'story_gardener': { icon: Sparkles, color: 'text-purple-400', label: 'Story Gardener' },
    'community_favorite': { icon: Heart, color: 'text-pink-400', label: 'Community Favorite' },
};

export default function ProfilePage() {
    const params = useParams();
    const router = useRouter();
    const username = params.username as string;
    const { user: currentUser, token } = useAuth();
    const { isFollowing, toggleFollow, setFollowStatus, subscribeToFollowChanges, version } = useFollow();

    const [profile, setProfile] = useState<UserProfile | null>(null);
    const [stories, setStories] = useState<Story[]>([]);
    const [contributions, setContributions] = useState<Contribution[]>([]);
    const [publishedWorks, setPublishedWorks] = useState<Contribution[]>([]);
    const [loading, setLoading] = useState(true);
    const [activeTab, setActiveTab] = useState('stories');

    // Modal State
    const [modalOpen, setModalOpen] = useState(false);
    const [modalTitle, setModalTitle] = useState('');
    const [modalUsers, setModalUsers] = useState<any[]>([]);
    const [modalLoading, setModalLoading] = useState(false);

    const decodedUsername = decodeURIComponent(username);
    const isOwnProfile = currentUser?.username?.toLowerCase() === decodedUsername?.toLowerCase();

    useEffect(() => {
        fetchProfile();
        fetchUserStories();
        if (isOwnProfile) {
            fetchUserContributions();
        } else {
            fetchUserPublishedWorks();
        }
    }, [username, isOwnProfile, token]);

    // Subscribe to follow changes to update counts
    useEffect(() => {
        const unsubscribe = subscribeToFollowChanges((data) => {
            // If someone in the modal was followed/unfollowed, or if the current profile was followed/unfollowed
            if (profile) {
                // If it's the current profile, we can update counts immediately if provided
                if (data.userId === profile._id && typeof data.followersCount === 'number') {
                    setProfile(prev => prev ? ({
                        ...prev,
                        socialStats: {
                            ...prev.socialStats,
                            followers: data.followersCount!
                        }
                    }) : null);
                } else {
                    // Otherwise, or if no count provided, refetch with a small delay to ensure DB consistency
                    setTimeout(() => fetchProfile(), 100);
                }
            }
        });

        return unsubscribe;
    }, [subscribeToFollowChanges]); // ✅ Removed 'profile' to prevent infinite loop

    const fetchProfile = async () => {
        try {
            // Add a timestamp to prevent any browser caching
            const response = await fetch(`/api/users/${username}?t=${Date.now()}`, {
                headers: token ? {
                    'Authorization': `Bearer ${token}`
                } : {}
            });
            if (response.ok) {
                const data = await response.json();
                setProfile(data.user);

                // Initialize follow status in global context
                if (data.user && data.user._id) {
                    setFollowStatus(data.user._id, data.user.isFollowing || false);
                }
            }
        } catch (error) {
            console.error('Failed to fetch profile:', error);
        } finally {
            setLoading(false);
        }
    };

    const fetchUserStories = async () => {
        try {
            const response = await fetch(`/api/stories?author=${username}`);
            if (response.ok) {
                const data = await response.json();
                setStories(data.stories);
            }
        } catch (error) {
            console.error('Failed to fetch stories:', error);
        }
    };

    const fetchUserContributions = async () => {
        try {
            const response = await fetch(`/api/users/${username}/contributions`);
            if (response.ok) {
                const data = await response.json();
                setContributions(data.contributions);
            }
        } catch (error) {
            console.error('Failed to fetch contributions:', error);
        }
    };

    const fetchUserPublishedWorks = async () => {
        try {
            const response = await fetch(`/api/users/${username}/published-works`);
            if (response.ok) {
                const data = await response.json();
                setPublishedWorks(data.publishedWorks);
            }
        } catch (error) {
            console.error('Failed to fetch published works:', error);
        }
    };

    const handleFollow = async () => {
        if (!currentUser || !profile) return;

        try {
            // toggleFollow handles its own optimistic update in FollowContext
            const isNowFollowing = await toggleFollow(profile._id, username);

            // We don't need to do setProfile here because the subscribeToFollowChanges 
            // listener below will catch the notification from toggleFollow and 
            // either update the count immediately (if returned by server) or refetch.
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
                headers: token ? {
                    'Authorization': `Bearer ${token}`
                } : {}
            });
            if (response.ok) {
                const data = await response.json();
                const userList = data[type];
                setModalUsers(userList);

                // Initialize follow status in global context for each user in the list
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

    if (loading) {
        return (
            <MainLayout>
                <ProfileHeaderSkeleton />
            </MainLayout>
        );
    }

    if (!profile) {
        return (
            <MainLayout>
                <div className="p-8 text-center space-y-4">
                    <h1 className="text-2xl font-bold text-foreground">User not found</h1>
                    <Button asChild variant="outline" className="border-border">
                        <Link href="/explore">
                            Explore Stories
                        </Link>
                    </Button>
                </div>
            </MainLayout>
        );
    }

    return (
        <MainLayout>
            <div className="flex flex-col min-h-screen pb-20 sm:pb-0">
                {/* Sticky Header with Menu/Back Button */}
                <header className="sticky top-0 z-[70] bg-background/80 backdrop-blur-md border-b border-border flex items-center justify-between px-3 sm:px-4 py-2 gap-4">
                    {/* Back Button - only on desktop */}
                    <Button
                        variant="ghost"
                        size="icon"
                        className="hidden sm:flex rounded-full h-8 w-8 sm:h-9 sm:w-9"
                        onClick={() => router.back()}
                    >
                        <ArrowLeft className="h-4 w-4 sm:h-5 sm:w-5" />
                    </Button>

                    <div className="flex-1">
                        <h1 className="text-base sm:text-lg font-bold text-foreground leading-tight">{profile.displayName}</h1>
                        <p className="text-[10px] sm:text-xs text-muted-foreground">{stories.length} stories</p>
                    </div>

                    {/* Mobile Menu - only on mobile, top-right */}
                    <div className="sm:hidden">
                        <MobileMenuButton />
                    </div>
                </header>

                {/* Profile Cover & Avatar Area */}
                <div className="relative pb-4">
                    {/* Cover Photo Mockup */}
                    <div className="h-32 sm:h-40 bg-card border-b border-border" />

                    <div className="px-3 sm:px-4 -mt-12 sm:-mt-16 flex justify-between items-end">
                        <div className="relative">
                            <div className="h-24 w-24 sm:h-32 sm:w-32 rounded-full bg-background p-1">
                                <div className="h-full w-full rounded-full bg-primary/10 border-4 border-background flex items-center justify-center text-3xl sm:text-4xl font-black text-primary">
                                    {(profile.displayName || profile.username || '?').charAt(0).toUpperCase()}
                                </div>
                            </div>
                        </div>
                        <div className="pb-4">
                            {isOwnProfile ? (
                                <Button asChild variant="outline" className="rounded-full font-bold border-border hover:bg-card">
                                    <Link href="/settings/profile">
                                        Edit profile
                                    </Link>
                                </Button>
                            ) : (
                                <Button
                                    onClick={handleFollow}
                                    disabled={!currentUser}
                                    className={cn(
                                        "rounded-full font-bold px-6",
                                        isFollowing(profile._id) ? "bg-background border border-border text-foreground hover:border-destructive hover:text-destructive hover:bg-destructive/5" : "bg-foreground text-background hover:bg-foreground/90"
                                    )}
                                >
                                    {!currentUser ? 'Login' : isFollowing(profile._id) ? 'Following' : 'Follow'}
                                </Button>
                            )}
                        </div>
                    </div>

                    {/* Profile Info */}
                    <div className="px-4 mt-2 space-y-3">
                        <div>
                            <h2 className="text-xl font-black text-foreground">{profile.displayName || profile.username}</h2>
                            <p className="text-[15px] text-muted-foreground">@{profile.username}</p>
                        </div>

                        {profile.bio && (
                            <p className="text-[15px] text-foreground/90 leading-tight">{profile.bio}</p>
                        )}

                        <div className="flex flex-wrap gap-x-4 gap-y-2 text-[15px] text-muted-foreground">
                            {profile.location && (
                                <div className="flex items-center gap-1">
                                    <MapPin className="h-4 w-4" />
                                    <span>{profile.location}</span>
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

                        <div className="flex gap-4 text-[15px]">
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
                <Tabs value={activeTab} onValueChange={setActiveTab} className="mt-2 w-full">
                    <TabsList className="bg-transparent border-b border-border w-full justify-start h-auto p-0 rounded-none overflow-x-auto no-scrollbar">
                        {(isOwnProfile ? ['stories', 'contributions', 'activity'] : ['stories', 'published', 'activity']).map(tab => (
                            <TabsTrigger
                                key={tab}
                                value={tab}
                                className="flex-1 px-4 py-4 text-[15px] font-bold capitalize transition-colors relative group data-[state=active]:bg-transparent data-[state=active]:text-foreground text-muted-foreground hover:bg-card/50"
                            >
                                <span>{tab === 'published' ? 'Published Works' : tab}</span>
                                {activeTab === tab && (
                                    <div className="absolute bottom-0 left-1/2 -translate-x-1/2 w-14 h-1 bg-primary rounded-full" />
                                )}
                            </TabsTrigger>
                        ))}
                    </TabsList>

                    <TabsContent value="stories" className="m-0 border-none">
                        {stories.length > 0 ? (
                            stories.map((story) => <StoryCard key={story._id} story={story} />)
                        ) : (
                            <div className="py-12 text-center text-muted-foreground">No stories written yet</div>
                        )}
                    </TabsContent>

                    <TabsContent value="contributions" className="m-0 border-none">
                        {contributions.length > 0 ? (
                            <div className="divide-y divide-border">
                                {contributions.map((contribution) => (
                                    <ContributionCard key={contribution._id} contribution={contribution} />
                                ))}
                            </div>
                        ) : (
                            <div className="py-12 text-center text-muted-foreground">No contributions yet</div>
                        )}
                    </TabsContent>

                    <TabsContent value="published" className="m-0 border-none">
                        {publishedWorks.length > 0 ? (
                            <div className="divide-y divide-border">
                                {publishedWorks.map((work) => (
                                    <ContributionCard key={work._id} contribution={work} />
                                ))}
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

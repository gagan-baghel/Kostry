'use client';

import { useState, useEffect } from 'react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Avatar, AvatarFallback } from '@/components/ui/avatar';
import { Loader2 } from 'lucide-react';
import Link from 'next/link';
import { useAuth } from '@/lib/contexts/AuthContext';
import { useFollow } from '@/lib/contexts/FollowContext';

interface SuggestedUser {
    _id: string;
    username: string;
    displayName: string;
    avatar?: string;
    isFollowing: boolean;
}

export function WhoToFollow() {
    const { user } = useAuth();
    const { isFollowing, toggleFollow, setFollowStatus } = useFollow();
    const [users, setUsers] = useState<SuggestedUser[]>([]);
    const [loading, setLoading] = useState(true);

    // Don't render if user is not logged in
    if (!user) {
        return null;
    }

    useEffect(() => {
        fetchSuggestedUsers();
    }, []);

    const fetchSuggestedUsers = async () => {
        try {
            setLoading(true);
            const token = localStorage.getItem('token'); // Use localStorage as a fallback or ensure token is available
            const response = await fetch('/api/users/suggested', {
                headers: token ? {
                    'Authorization': `Bearer ${token}`
                } : {}
            });

            if (!response.ok) {
                throw new Error('Failed to fetch suggested users');
            }

            const data = await response.json();
            setUsers(data.users || []);

            // Initialize follow states in global context
            data.users?.forEach((u: SuggestedUser) => {
                setFollowStatus(u._id, u.isFollowing || false);
            });
        } catch (err) {
            console.error('Error fetching suggested users:', err);
        } finally {
            setLoading(false);
        }
    };

    const handleFollow = async (userId: string, username: string) => {
        if (!user) {
            return;
        }

        await toggleFollow(userId, username);
    };

    const getInitials = (name: string) => {
        if (!name) return '??';
        return name
            .split(' ')
            .map(n => n[0])
            .join('')
            .toUpperCase()
            .slice(0, 2);
    };

    if (loading) {
        return (
            <Card className="bg-card border-border">
                <CardHeader>
                    <CardTitle className="text-lg font-bold text-foreground">Who to follow</CardTitle>
                </CardHeader>
                <CardContent className="flex items-center justify-center py-8">
                    <Loader2 className="h-6 w-6 animate-spin text-primary" />
                </CardContent>
            </Card>
        );
    }

    if (users.length === 0) {
        return null;
    }

    return (
        <Card className="bg-card border-border">
            <CardHeader>
                <CardTitle className="text-lg font-bold text-foreground">Who to follow</CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
                {users.map((suggestedUser) => (
                    <div key={suggestedUser._id} className="flex items-center justify-between">
                        <Link
                            href={`/profile/${suggestedUser.username}`}
                            className="flex items-center gap-3 flex-1 min-w-0 group"
                        >
                            <Avatar className="h-10 w-10 bg-primary/20 flex-shrink-0">
                                <AvatarFallback className="bg-primary/20 text-primary font-semibold">
                                    {getInitials(suggestedUser.displayName || suggestedUser.username)}
                                </AvatarFallback>
                            </Avatar>
                            <div className="flex-1 min-w-0">
                                <p className="text-sm font-semibold text-foreground group-hover:text-primary transition-colors truncate">
                                    {suggestedUser.displayName}
                                </p>
                                <p className="text-xs text-muted-foreground truncate">
                                    @{suggestedUser.username}
                                </p>
                            </div>
                        </Link>
                        <Button
                            size="sm"
                            variant={isFollowing(suggestedUser._id) ? 'outline' : 'default'}
                            onClick={() => handleFollow(suggestedUser._id, suggestedUser.username)}
                            className={
                                isFollowing(suggestedUser._id)
                                    ? 'text-foreground border-border hover:bg-card/80'
                                    : 'bg-primary text-primary-foreground hover:bg-primary/90'
                            }
                        >
                            {isFollowing(suggestedUser._id) ? 'Following' : 'Follow'}
                        </Button>
                    </div>
                ))}
            </CardContent>
        </Card>
    );
}

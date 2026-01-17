'use client';

import { useState, useEffect } from 'react';
import { Button } from "@/components/ui/button";
import Link from 'next/link';
import { useAuth } from '@/lib/contexts/AuthContext';
import { useFollow } from '@/lib/contexts/FollowContext';

interface UserPreview {
    _id: string;
    username: string;
    displayName: string;
    isFollowing?: boolean;
}

export function RecommendedUsers() {
    const { user } = useAuth();
    const { isFollowing, toggleFollow, setFollowStatus } = useFollow();
    const [users, setUsers] = useState<UserPreview[]>([]);
    const [loading, setLoading] = useState(true);

    useEffect(() => {
        if (user) {
            fetchRecommendedUsers();
        }
    }, [user]);

    const fetchRecommendedUsers = async () => {
        try {
            const token = localStorage.getItem('kostry_token');
            const response = await fetch('/api/users/suggested', {
                headers: token ? {
                    'Authorization': `Bearer ${token}`
                } : {}
            });
            if (response.ok) {
                const data = await response.json();
                setUsers(data.users || []);

                // Initialize follow states in global context
                data.users?.forEach((u: UserPreview) => {
                    setFollowStatus(u._id, u.isFollowing || false);
                });
            }
        } catch (error) {
            console.error('Error fetching recommended users:', error);
        } finally {
            setLoading(false);
        }
    };

    const handleFollow = async (userId: string, username: string) => {
        if (!user) return;
        await toggleFollow(userId, username);
    };

    if (!user || loading || users.length === 0) {
        return null;
    }

    return (
        <div className="bg-white/[0.02] border border-white/5 rounded-xl p-4">
            <h3 className="font-medium text-sm mb-4 text-white/90 uppercase tracking-wider">Who to follow</h3>
            <div className="space-y-4">
                {users.map((recommendedUser) => (
                    <div key={recommendedUser._id} className="flex items-center justify-between group">
                        <Link href={`/profile/${recommendedUser.username}`} className="flex items-center gap-3">
                            <div className="h-9 w-9 rounded-full bg-white/5 flex items-center justify-center text-white/60 font-bold text-xs border border-white/10 group-hover:border-white/20 transition-colors">
                                {recommendedUser.displayName.charAt(0).toUpperCase()}
                            </div>
                            <div>
                                <div className="font-medium text-sm text-white/90 group-hover:text-primary transition-colors">
                                    {recommendedUser.displayName}
                                </div>
                                <div className="text-[10px] text-white/40">@{recommendedUser.username}</div>
                            </div>
                        </Link>
                        <Button
                            variant="outline"
                            size="sm"
                            onClick={() => handleFollow(recommendedUser._id, recommendedUser.username)}
                            className={
                                isFollowing(recommendedUser._id)
                                    ? "h-7 text-xs bg-transparent border-white/10 text-white/60 hover:text-white hover:bg-white/5 px-3 rounded-full"
                                    : "h-7 text-xs bg-white/10 border-white/20 text-white hover:bg-white/20 px-3 rounded-full"
                            }
                        >
                            {isFollowing(recommendedUser._id) ? 'Following' : 'Follow'}
                        </Button>
                    </div>
                ))}
            </div>
        </div>
    );
}

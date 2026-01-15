'use client';

import { useState, useEffect, useCallback } from 'react';
import { StoryCard } from './StoryCard';
import { StoryCardSkeleton } from '@/components/skeletons/StoryCardSkeleton';

import { useAuth } from '@/lib/contexts/AuthContext';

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

interface StoryListProps {
    filter?: 'trending' | 'new' | 'popular' | 'following';
    genre?: string;
    authorId?: string;
    search?: string;
}

export function StoryList({ filter = 'trending', genre, authorId, search }: StoryListProps) {
    const { token } = useAuth();
    const [stories, setStories] = useState<Story[]>([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState('');

    // PERFORMANCE: Memoize fetchStories to prevent recreation on every render
    const fetchStories = useCallback(async () => {
        try {
            setLoading(true);
            const params = new URLSearchParams();

            if (filter) params.append('sort', filter);
            if (genre) params.append('genre', genre);
            if (authorId) params.append('author', authorId);
            if (search) params.append('search', search);

            const headers: HeadersInit = {};
            if (token) {
                headers['Authorization'] = `Bearer ${token}`;
            }

            const response = await fetch(`/api/stories?${params.toString()}`, {
                headers
            });

            if (!response.ok) {
                throw new Error('Failed to fetch stories');
            }

            const data = await response.json();
            setStories(data.stories);
        } catch (err: any) {
            setError(err.message);
        } finally {
            setLoading(false);
        }
    }, [filter, genre, authorId, search, token]);

    useEffect(() => {
        fetchStories();
    }, [fetchStories]);

    if (loading) {
        return (
            <div className="space-y-0">
                <StoryCardSkeleton count={3} />
            </div>
        );
    }

    if (error) {
        return (
            <div className="text-center py-12">
                <p className="text-destructive">{error}</p>
            </div>
        );
    }

    if (stories.length === 0) {
        return (
            <div className="text-center py-12">
                <p className="text-muted-foreground">No stories found</p>
            </div>
        );
    }

    return (
        <div className="space-y-3">
            {stories.map((story) => (
                <StoryCard key={story._id} story={story} />
            ))}
        </div>
    );
}

'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { VolumeX } from 'lucide-react';
import { Button } from '@/components/ui/button';
import type { Author } from '@/lib/types';

/**
 * Authors muted from the reader's feeds via "Mute @user in your feed", with a
 * way back. Muting only shapes For You, Following and Who to follow; their
 * stories stay reachable by link and on their profile.
 */
export function MutedAuthors() {
    const [authors, setAuthors] = useState<Author[]>([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);
    const [pending, setPending] = useState<string | null>(null);

    const load = useCallback(async (signal?: AbortSignal) => {
        try {
            setLoading(true);
            setError(null);
            const response = await fetch('/api/feed/feedback', { credentials: 'include', signal });
            if (!response.ok) throw new Error('Failed to load');
            const data = await response.json();
            setAuthors(data.mutedAuthors || []);
        } catch (err) {
            if ((err as Error)?.name === 'AbortError') return;
            setError('Unable to load muted authors.');
        } finally {
            setLoading(false);
        }
    }, []);

    useEffect(() => {
        const controller = new AbortController();
        load(controller.signal);
        return () => controller.abort();
    }, [load]);

    const unmute = async (authorId: string) => {
        setPending(authorId);
        try {
            const response = await fetch(`/api/feed/feedback?authorId=${encodeURIComponent(authorId)}`, {
                method: 'DELETE',
                credentials: 'include',
            });
            if (!response.ok) throw new Error('Failed to unmute');
            setAuthors((prev) => prev.filter((a) => a._id !== authorId));
        } catch {
            setError('Couldn’t unmute. Please try again.');
        } finally {
            setPending(null);
        }
    };

    return (
        <div className="space-y-3 pb-10 sm:space-y-6">
            <div className="flex items-center gap-3">
                <div className="rounded-full border border-primary/20 bg-primary/10 p-2">
                    <VolumeX className="h-4 w-4 text-primary" />
                </div>
                <h2 className="text-xl font-bold text-foreground">Muted in your feed</h2>
            </div>
            <div className="rounded-2xl border border-border bg-card/30 p-4 text-sm sm:p-6 space-y-3">
                {loading ? (
                    <p className="text-muted-foreground">Loading…</p>
                ) : authors.length === 0 && !error ? (
                    <p className="text-muted-foreground">
                        You haven’t muted anyone. Use the ··· menu on a story in For You to see less of an author.
                    </p>
                ) : (
                    authors.map((author) => (
                        <div key={author._id} className="flex items-center justify-between gap-3">
                            <div className="min-w-0">
                                <p className="font-semibold text-foreground truncate">{author.displayName}</p>
                                {author.username ? (
                                    <Link href={`/profile/${author.username}`} className="text-xs text-muted-foreground hover:underline">
                                        @{author.username}
                                    </Link>
                                ) : null}
                            </div>
                            <Button
                                size="sm"
                                variant="outline"
                                className="rounded-full"
                                disabled={pending === author._id}
                                onClick={() => author._id && unmute(author._id)}
                            >
                                Unmute
                            </Button>
                        </div>
                    ))
                )}
                {error && (
                    <div className="flex items-center justify-between gap-3 text-destructive">
                        <span>{error}</span>
                        <button className="text-primary text-sm font-medium hover:underline" onClick={() => load()}>
                            Try again
                        </button>
                    </div>
                )}
            </div>
        </div>
    );
}

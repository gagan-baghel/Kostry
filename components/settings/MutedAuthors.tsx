'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { VolumeX } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import type { Author } from '@/lib/types';
import { SettingsSection } from './SettingsSection';

/**
 * Authors muted from the reader's feeds via "Mute @user in your feed", with a
 * way back. Muting only shapes For You, Following and Who to follow; their
 * stories stay reachable by link and on their profile.
 */
export function MutedAuthors({ index }: { index?: number }) {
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
        <SettingsSection title="Muted in your feed" index={index}>
            {loading ? (
                <div className="space-y-2.5 p-4">
                    <Skeleton className="h-4 w-2/3" />
                    <Skeleton className="h-4 w-1/2" />
                </div>
            ) : authors.length === 0 && !error ? (
                <div className="flex items-start gap-3 p-4">
                    <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-muted/40 text-muted-foreground">
                        <VolumeX className="h-4 w-4" />
                    </span>
                    <p className="text-sm leading-relaxed text-muted-foreground">
                        You haven’t muted anyone. Use the ··· menu on a story in For You to see less of an author.
                    </p>
                </div>
            ) : (
                <ul className="divide-y divide-border/60">
                    {authors.map((author, i) => (
                        <li
                            key={author._id}
                            className="stagger-item flex items-center justify-between gap-3 px-4 py-3"
                            style={{ '--i': i } as React.CSSProperties}
                        >
                            <div className="flex min-w-0 items-center gap-3">
                                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-primary/10 text-sm font-bold text-primary">
                                    {(author.displayName || author.username || '?').charAt(0).toUpperCase()}
                                </span>
                                <div className="min-w-0">
                                    <p className="truncate text-sm font-semibold text-foreground">{author.displayName}</p>
                                    {author.username ? (
                                        <Link href={`/profile/${author.username}`} className="text-xs text-muted-foreground hover:underline">
                                            @{author.username}
                                        </Link>
                                    ) : null}
                                </div>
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
                        </li>
                    ))}
                </ul>
            )}
            {error && (
                <div className="flex items-center justify-between gap-3 border-t border-border/60 px-4 py-3 text-sm text-destructive">
                    <span>{error}</span>
                    <button className="text-primary text-sm font-medium hover:underline" onClick={() => load()}>
                        Try again
                    </button>
                </div>
            )}
        </SettingsSection>
    );
}

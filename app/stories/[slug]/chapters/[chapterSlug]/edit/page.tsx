'use client';

import { useEffect, useState } from 'react';
import { useParams, useRouter } from 'next/navigation';
import Link from 'next/link';
import { ArrowLeft } from 'lucide-react';
import { MainLayout } from '@/components/layout/MainLayout';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { useAuth } from '@/lib/contexts/AuthContext';

type EditableChapter = { _id: string; title: string; content: string; author?: { _id?: string } };

export default function EditChapterPage() {
    const router = useRouter();
    const params = useParams();
    const storySlug = params.slug as string;
    const chapterSlug = params.chapterSlug as string;
    const { user, loading: authLoading } = useAuth();
    const [chapter, setChapter] = useState<EditableChapter | null>(null);
    const [title, setTitle] = useState('');
    const [content, setContent] = useState('');
    const [loading, setLoading] = useState(true);
    const [saving, setSaving] = useState(false);
    const [error, setError] = useState('');

    const chapterHref = `/stories/${storySlug}/chapters/${chapterSlug}`;

    useEffect(() => {
        let cancelled = false;
        (async () => {
            try {
                // Scoped to the story: chapter slugs are only unique within one.
                const response = await fetch(
                    `/api/chapters/${encodeURIComponent(chapterSlug)}?story=${encodeURIComponent(storySlug)}`,
                    { credentials: 'include' }
                );
                const data = await response.json().catch(() => ({}));
                if (!response.ok) throw new Error(data.error || 'Episode not found');
                if (cancelled) return;
                setChapter(data.chapter);
                setTitle(data.chapter.title);
                setContent(data.chapter.content);
            } catch (err) {
                if (!cancelled) setError(err instanceof Error ? err.message : 'Episode not found');
            } finally {
                if (!cancelled) setLoading(false);
            }
        })();
        return () => {
            cancelled = true;
        };
    }, [storySlug, chapterSlug]);

    const isAuthor = !!user && !!chapter && String(chapter.author?._id) === String(user._id);

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!chapter) return;
        if (content.trim().length < 100) {
            setError('Episode content must be at least 100 characters');
            return;
        }
        setSaving(true);
        setError('');
        try {
            const response = await fetch(`/api/chapters/${chapter._id}`, {
                method: 'PUT',
                headers: { 'Content-Type': 'application/json' },
                credentials: 'include',
                body: JSON.stringify({ title, content }),
            });
            const data = await response.json().catch(() => ({}));
            if (!response.ok) throw new Error(data.error || 'Failed to save changes');
            router.push(chapterHref);
            router.refresh();
        } catch (err) {
            setError(err instanceof Error ? err.message : 'Failed to save changes');
            setSaving(false);
        }
    };

    return (
        <MainLayout>
            <div className="flex flex-col min-h-screen">
                <header className="sticky top-0 z-[70] bg-background/80 backdrop-blur-md border-b border-border flex items-center px-4 py-2 gap-8">
                    <Button asChild variant="ghost" size="icon" className="rounded-full h-9 w-9">
                        <Link href={chapterHref} aria-label="Back to episode">
                            <ArrowLeft className="h-5 w-5" />
                        </Link>
                    </Button>
                    <h1 className="text-lg font-bold text-foreground leading-tight">Edit episode</h1>
                </header>

                <div className="p-3 sm:p-4">
                    {loading || authLoading ? (
                        <p className="text-sm text-muted-foreground">Loading…</p>
                    ) : !chapter ? (
                        <p className="text-sm text-destructive">{error}</p>
                    ) : !isAuthor ? (
                        <p className="text-sm text-muted-foreground">Only the author of this episode can edit it.</p>
                    ) : (
                        <form onSubmit={handleSubmit} className="space-y-4 sm:space-y-6">
                            <div className="space-y-2">
                                <Label htmlFor="title" className="text-[13px] font-bold text-muted-foreground ml-1">EPISODE NAME</Label>
                                <Input
                                    id="title"
                                    value={title}
                                    onChange={(e) => setTitle(e.target.value)}
                                    required
                                    maxLength={200}
                                    className="bg-transparent border-border text-foreground h-12 text-lg font-bold px-4 rounded-xl focus-visible:ring-1 focus-visible:ring-primary/20"
                                />
                            </div>
                            <div className="space-y-2">
                                <Label htmlFor="content" className="text-[13px] font-bold text-muted-foreground ml-1">EPISODE CONTENT</Label>
                                <div className="relative">
                                    <Textarea
                                        id="content"
                                        value={content}
                                        onChange={(e) => setContent(e.target.value)}
                                        required
                                        maxLength={20000}
                                        className="bg-transparent border-border text-foreground min-h-[400px] px-6 py-6 rounded-xl focus-visible:ring-1 focus-visible:ring-primary/20 leading-relaxed font-serif text-lg tracking-wide"
                                    />
                                    <div className="absolute bottom-4 right-4 text-xs text-muted-foreground/40 font-mono">
                                        {content.length} chars
                                    </div>
                                </div>
                                <p className="text-[12px] text-muted-foreground/60 pl-1 italic">
                                    The link stays the same even if you rename the episode.
                                </p>
                            </div>

                            {error && (
                                <div className="bg-destructive/10 border border-destructive/20 rounded-lg p-4 text-destructive text-sm font-medium">
                                    {error}
                                </div>
                            )}

                            <div className="flex justify-end gap-2">
                                <Button asChild variant="outline" className="h-12 px-6 rounded-full">
                                    <Link href={chapterHref}>Cancel</Link>
                                </Button>
                                <Button
                                    type="submit"
                                    disabled={saving || content.trim().length < 100}
                                    className="h-12 px-10 bg-primary text-primary-foreground hover:bg-primary/90 font-black rounded-full"
                                >
                                    {saving ? 'Saving...' : 'Save changes'}
                                </Button>
                            </div>
                        </form>
                    )}
                </div>
            </div>
        </MainLayout>
    );
}

'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { MoreHorizontal } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogFooter,
    DialogHeader,
    DialogTitle,
} from '@/components/ui/dialog';
import {
    DropdownMenu,
    DropdownMenuContent,
    DropdownMenuItem,
    DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { useAuth } from '@/lib/contexts/AuthContext';
import { GENRES } from '@/lib/genres';
import { cn } from '@/lib/utils';

type OwnedStory = {
    _id: string;
    title: string;
    description: string;
    genre?: string;
    tags?: string[];
    authorId?: string;
};

/**
 * Edit details / delete for the story's author; renders nothing for anyone
 * else. The page is cached for every visitor, so ownership is decided here in
 * the browser, and the API enforces it again.
 */
export function StoryOwnerMenu({ story }: { story: OwnedStory }) {
    const router = useRouter();
    const { user } = useAuth();
    const [dialog, setDialog] = useState<'edit' | 'delete' | null>(null);
    const [form, setForm] = useState({
        title: story.title,
        description: story.description,
        genre: story.genre || GENRES[0],
        tags: (story.tags || []).join(', '),
    });
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState('');

    if (!user || !story.authorId || String(user._id) !== story.authorId) return null;

    const onOpenChange = (open: boolean) => {
        if (busy || open) return;
        setDialog(null);
        setError('');
    };

    const save = async (e: React.FormEvent) => {
        e.preventDefault();
        setBusy(true);
        setError('');
        try {
            const response = await fetch(`/api/stories/${story._id}`, {
                method: 'PUT',
                headers: { 'Content-Type': 'application/json' },
                credentials: 'include',
                body: JSON.stringify({
                    ...form,
                    tags: form.tags.split(',').map((tag) => tag.trim()).filter(Boolean),
                }),
            });
            const data = await response.json().catch(() => ({}));
            if (!response.ok) throw new Error(data.error || 'Failed to save changes');
            setDialog(null);
            router.refresh();
        } catch (err) {
            setError(err instanceof Error ? err.message : 'Failed to save changes');
        } finally {
            setBusy(false);
        }
    };

    const remove = async () => {
        setBusy(true);
        setError('');
        try {
            const response = await fetch(`/api/stories/${story._id}`, { method: 'DELETE', credentials: 'include' });
            const data = await response.json().catch(() => ({}));
            if (!response.ok) throw new Error(data.error || 'Failed to delete story');
            // Deleted or archived, this page no longer exists either way.
            router.push(`/profile/${user.username}`);
            router.refresh();
        } catch (err) {
            setError(err instanceof Error ? err.message : 'Failed to delete story');
            setBusy(false);
        }
    };

    return (
        <>
            {/* Non-modal, so closing it can't leave the page inert when a dialog opens from it. */}
            <DropdownMenu modal={false}>
                <DropdownMenuTrigger asChild>
                    <Button
                        variant="ghost"
                        size="icon"
                        className="rounded-full h-7 w-7 sm:h-9 sm:w-9 text-muted-foreground"
                        aria-label="Manage story"
                    >
                        <MoreHorizontal className="h-4 w-4 sm:h-5 sm:w-5" />
                    </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end" className="w-40">
                    <DropdownMenuItem onClick={() => setDialog('edit')}>Edit details</DropdownMenuItem>
                    <DropdownMenuItem className="text-destructive" onClick={() => setDialog('delete')}>
                        Delete story
                    </DropdownMenuItem>
                </DropdownMenuContent>
            </DropdownMenu>

            <Dialog open={dialog === 'edit'} onOpenChange={onOpenChange}>
                <DialogContent>
                    <DialogHeader>
                        <DialogTitle>Edit story details</DialogTitle>
                        <DialogDescription>The story&rsquo;s link stays the same even if you rename it.</DialogDescription>
                    </DialogHeader>
                    <form onSubmit={save} className="space-y-4">
                        <div className="space-y-2">
                            <Label htmlFor="story-title">Title</Label>
                            <Input
                                id="story-title"
                                value={form.title}
                                onChange={(e) => setForm({ ...form, title: e.target.value })}
                                required
                                maxLength={200}
                            />
                        </div>
                        <div className="space-y-2">
                            <Label htmlFor="story-description">About</Label>
                            <Textarea
                                id="story-description"
                                value={form.description}
                                onChange={(e) => setForm({ ...form, description: e.target.value })}
                                required
                                maxLength={2000}
                                rows={4}
                            />
                        </div>
                        <div className="space-y-2">
                            <Label>Genre</Label>
                            <div className="flex flex-wrap gap-2">
                                {GENRES.map((genre) => (
                                    <Button
                                        key={genre}
                                        type="button"
                                        size="sm"
                                        variant={form.genre === genre ? 'default' : 'outline'}
                                        onClick={() => setForm({ ...form, genre })}
                                        className={cn('h-8 rounded-full px-4 text-xs', form.genre !== genre && 'text-muted-foreground')}
                                    >
                                        {genre}
                                    </Button>
                                ))}
                            </div>
                        </div>
                        <div className="space-y-2">
                            <Label htmlFor="story-tags">Tags</Label>
                            <Input
                                id="story-tags"
                                value={form.tags}
                                onChange={(e) => setForm({ ...form, tags: e.target.value })}
                                placeholder="magic, adventure, dragons..."
                            />
                        </div>
                        {error && <p className="text-sm text-destructive">{error}</p>}
                        <DialogFooter>
                            <Button type="button" variant="outline" onClick={() => onOpenChange(false)} disabled={busy}>
                                Cancel
                            </Button>
                            <Button type="submit" disabled={busy}>
                                {busy ? 'Saving…' : 'Save'}
                            </Button>
                        </DialogFooter>
                    </form>
                </DialogContent>
            </Dialog>

            <Dialog open={dialog === 'delete'} onOpenChange={onOpenChange}>
                <DialogContent>
                    <DialogHeader>
                        <DialogTitle>Delete this story?</DialogTitle>
                        <DialogDescription>
                            A story with only its first episode is deleted for good, along with its comments. A story
                            with more episodes is archived instead: hidden from readers, with every episode kept. You can
                            restore it from your profile.
                        </DialogDescription>
                    </DialogHeader>
                    {error && <p className="text-sm text-destructive">{error}</p>}
                    <DialogFooter>
                        <Button variant="outline" onClick={() => onOpenChange(false)} disabled={busy}>
                            Cancel
                        </Button>
                        <Button variant="destructive" onClick={remove} disabled={busy}>
                            {busy ? 'Deleting…' : 'Delete story'}
                        </Button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>
        </>
    );
}

'use client';

import { useState } from 'react';
import Link from 'next/link';
import { Trash2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogFooter,
    DialogHeader,
    DialogTitle,
} from '@/components/ui/dialog';
import { useAuth } from '@/lib/contexts/AuthContext';

/**
 * Settings → Delete account. What is erased and what stays (anonymised) is
 * spelled out in /privacy; the server side is DELETE /api/auth/me.
 */
export function DeleteAccount() {
    const { user } = useAuth();
    const [open, setOpen] = useState(false);
    const [confirmText, setConfirmText] = useState('');
    const [deleting, setDeleting] = useState(false);
    const [error, setError] = useState<string | null>(null);

    if (!user) return null;

    const handleDelete = async () => {
        setDeleting(true);
        setError(null);
        try {
            const response = await fetch('/api/auth/me', { method: 'DELETE', credentials: 'include' });
            if (!response.ok) {
                const data = await response.json().catch(() => ({}));
                throw new Error(data.error || 'Failed to delete account');
            }
            // A full reload, not a client navigation: nothing of the deleted
            // account should survive in memory.
            window.location.assign('/');
        } catch (err) {
            setError(err instanceof Error ? err.message : 'Failed to delete account');
            setDeleting(false);
        }
    };

    return (
        <div className="space-y-3 pb-10 sm:space-y-6">
            <div className="flex items-center gap-3">
                <div className="rounded-full border border-destructive/20 bg-destructive/10 p-2">
                    <Trash2 className="h-4 w-4 text-destructive" />
                </div>
                <h2 className="text-xl font-bold text-foreground">Delete account</h2>
            </div>
            <div className="rounded-2xl border border-border bg-card/30 p-4 text-sm sm:p-6 space-y-3">
                <p className="text-muted-foreground">
                    Erases your profile, email, bookmarks, reading history and follows, and signs you out everywhere.
                    Stories, chapters and comments you published stay online as &ldquo;Anonymous&rdquo;.{' '}
                    <Link href="/privacy" className="text-primary hover:underline">Details</Link>
                </p>
                <Button
                    variant="outline"
                    className="rounded-full border-destructive/40 text-destructive hover:bg-destructive/10 hover:text-destructive"
                    onClick={() => setOpen(true)}
                >
                    Delete my account
                </Button>
            </div>

            <Dialog
                open={open}
                onOpenChange={(next) => {
                    if (deleting) return;
                    setOpen(next);
                    setConfirmText('');
                    setError(null);
                }}
            >
                <DialogContent>
                    <DialogHeader>
                        <DialogTitle>Delete your account?</DialogTitle>
                        <DialogDescription>
                            This can&rsquo;t be undone. Type <strong className="text-foreground">{user.username}</strong> to confirm.
                        </DialogDescription>
                    </DialogHeader>
                    <Input
                        value={confirmText}
                        onChange={(e) => setConfirmText(e.target.value)}
                        aria-label="Type your username to confirm"
                        autoComplete="off"
                        autoCapitalize="off"
                    />
                    {error && <p className="text-sm text-destructive">{error}</p>}
                    <DialogFooter>
                        <Button variant="outline" onClick={() => setOpen(false)} disabled={deleting}>
                            Cancel
                        </Button>
                        <Button
                            variant="destructive"
                            onClick={handleDelete}
                            disabled={deleting || confirmText.trim() !== user.username}
                        >
                            {deleting ? 'Deleting…' : 'Delete account'}
                        </Button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>
        </div>
    );
}

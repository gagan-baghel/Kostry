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
import { SettingsSection } from './SettingsSection';
import { clearLocalAccountData } from '@/lib/auth/client-cleanup';
import { forgetAccount } from '@/lib/client/remembered-account';

/**
 * Settings → Delete account. What is erased and what stays (anonymised) is
 * spelled out in /privacy; the server side is DELETE /api/auth/me.
 */
export function DeleteAccount({ index }: { index?: number }) {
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
            await clearLocalAccountData(user._id);
            forgetAccount();
            window.location.assign('/');
        } catch (err) {
            setError(err instanceof Error ? err.message : 'Failed to delete account');
            setDeleting(false);
        }
    };

    return (
        <SettingsSection title="Danger zone" tone="danger" index={index}>
            <div className="space-y-4 p-4">
                <div className="flex items-start gap-3">
                    <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-destructive/10 text-destructive">
                        <Trash2 className="h-4 w-4" />
                    </span>
                    <div className="min-w-0">
                        <p className="text-sm font-semibold text-foreground">Delete account</p>
                        <p className="mt-0.5 text-sm leading-relaxed text-muted-foreground">
                            Erases your profile, email, bookmarks, reading history and follows, and signs you out everywhere.
                            Stories, chapters and comments you published stay online as &ldquo;Anonymous&rdquo;.{' '}
                            <Link href="/privacy" className="text-primary hover:underline">Details</Link>
                        </p>
                    </div>
                </div>
                <Button
                    variant="outline"
                    className="h-10 w-full rounded-full border-destructive/40 font-bold text-destructive hover:bg-destructive/10 hover:text-destructive sm:w-auto"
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
        </SettingsSection>
    );
}

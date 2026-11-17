'use client';

import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { apiFetch, errorMessage } from '@/lib/client/api';
import type { Story } from '@/lib/types';

/**
 * An unpublished story on its owner's profile. Its page 404s for everyone, so
 * there is no link, only the way back: publishing it again.
 */
export function HiddenStoryRow({ story, onRestored }: { story: Story; onRestored: (id: string) => void }) {
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState('');

    const restore = async () => {
        setBusy(true);
        setError('');
        try {
            await apiFetch(`/api/stories/${story._id}`, { method: 'PUT', json: { status: 'published' } });
            onRestored(story._id);
        } catch (err) {
            setError(errorMessage(err, 'Failed to restore story'));
            setBusy(false);
        }
    };

    return (
        <div className="flex items-center gap-3 px-4 sm:px-5 py-3 border-b border-border/60 bg-muted/10">
            <div className="min-w-0 flex-1">
                <div className="flex items-center gap-2">
                    <span className="shrink-0 rounded border border-border bg-muted/40 px-1.5 py-0.5 text-[10px] font-black uppercase tracking-wider text-muted-foreground">
                        {story.status === 'draft' ? 'Draft' : 'Archived'}
                    </span>
                    <span className="truncate text-[15px] font-semibold text-muted-foreground">{story.title}</span>
                </div>
                <p className="mt-0.5 text-[12px] text-muted-foreground">
                    {error || 'Only you can see this. Readers can’t open it until you restore it.'}
                </p>
            </div>
            <Button size="sm" variant="outline" className="shrink-0 rounded-full" onClick={restore} disabled={busy}>
                {busy ? 'Restoring…' : 'Restore'}
            </Button>
        </div>
    );
}

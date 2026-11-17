'use client';

import { Copy, Share2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { toast } from '@/lib/client/toast';

export type PublishedWork = {
    /** What was published, in the reader's words: "story", "episode". */
    kind: string;
    title: string;
    /** Site-relative path of the published page. */
    path: string;
};

/**
 * Shown right after publishing, the moment an author most wants to tell people.
 * Closing it by any route continues to the published page.
 */
export function PublishedShareDialog({ work, onDone }: { work: PublishedWork | null; onDone: (path: string) => void }) {
    if (!work) return null;

    const url = new URL(work.path, window.location.origin).href;
    const text = `I just published "${work.title}" on Kostry. Read it, or write what happens next:`;
    const canNativeShare = typeof navigator.share === 'function';

    const copy = async () => {
        try {
            await navigator.clipboard.writeText(url);
            toast('Link copied');
        } catch {
            toast('Could not copy the link');
        }
    };
    const nativeShare = () => navigator.share({ title: work.title, text, url }).catch(() => undefined);

    const linkClass =
        'inline-flex h-10 items-center justify-center rounded-full border border-border px-4 text-sm font-medium text-foreground hover:bg-card transition-colors';

    return (
        <Dialog
            open
            onOpenChange={(open) => {
                if (!open) onDone(work.path);
            }}
        >
            <DialogContent className="z-[90]">
                <DialogHeader>
                    <DialogTitle>Your {work.kind} is live</DialogTitle>
                    <DialogDescription>
                        Stories grow when people find them. Share &ldquo;{work.title}&rdquo; while it&rsquo;s fresh.
                    </DialogDescription>
                </DialogHeader>
                <div className="grid grid-cols-2 gap-2">
                    {canNativeShare && (
                        <Button onClick={nativeShare} className="col-span-2 rounded-full h-10">
                            <Share2 className="h-4 w-4" /> Share
                        </Button>
                    )}
                    <a
                        className={linkClass}
                        href={`https://x.com/intent/post?text=${encodeURIComponent(text)}&url=${encodeURIComponent(url)}`}
                        target="_blank"
                        rel="noopener noreferrer"
                    >
                        Post on X
                    </a>
                    <a
                        className={linkClass}
                        href={`https://wa.me/?text=${encodeURIComponent(`${text} ${url}`)}`}
                        target="_blank"
                        rel="noopener noreferrer"
                    >
                        WhatsApp
                    </a>
                    <Button variant="outline" onClick={copy} className="col-span-2 rounded-full h-10">
                        <Copy className="h-4 w-4" /> Copy link
                    </Button>
                </div>
                <Button variant="ghost" onClick={() => onDone(work.path)} className="rounded-full">
                    View {work.kind}
                </Button>
            </DialogContent>
        </Dialog>
    );
}

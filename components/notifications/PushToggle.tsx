'use client';

import { useEffect, useState } from 'react';
import { BellRing } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { disablePush, enablePush, getPushState, type PushState } from '@/lib/client/push';
import { toast } from '@/lib/client/toast';

/** Opt in to (or out of) push on this device. Renders nothing where push cannot work. */
export function PushToggle() {
    const [state, setState] = useState<PushState>('unavailable');
    const [busy, setBusy] = useState(false);

    useEffect(() => {
        getPushState()
            .then(setState)
            .catch(() => undefined);
    }, []);

    if (state === 'unavailable') return null;

    const toggle = async () => {
        setBusy(true);
        try {
            const next = state === 'on' ? await disablePush() : await enablePush();
            setState(next);
            if (next === 'on') toast('Push notifications are on');
            if (next === 'blocked') toast('Notifications are blocked in your browser settings');
        } catch {
            toast('Could not change push notifications');
        } finally {
            setBusy(false);
        }
    };

    return (
        <div className="flex items-center gap-3 px-3 sm:px-4 py-3 border-b border-border bg-card/30">
            <BellRing className="h-5 w-5 shrink-0 text-primary" />
            <p className="flex-1 text-sm text-muted-foreground">
                {state === 'on'
                    ? 'Push notifications are on for this device.'
                    : state === 'blocked'
                      ? 'Notifications are blocked for Kostry in your browser settings.'
                      : 'Know the moment someone continues, likes or replies to your story.'}
            </p>
            {state !== 'blocked' && (
                <Button
                    size="sm"
                    variant={state === 'on' ? 'ghost' : 'default'}
                    className="rounded-full shrink-0"
                    onClick={toggle}
                    disabled={busy}
                >
                    {state === 'on' ? 'Turn off' : 'Turn on'}
                </Button>
            )}
        </div>
    );
}

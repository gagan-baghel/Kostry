import type { CSSProperties, ReactNode } from 'react';
import { cn } from '@/lib/utils';

/**
 * One group on the settings page: a small label over a card. `index` staggers
 * the sections in as the page opens.
 */
export function SettingsSection({
    title,
    index = 0,
    tone = 'default',
    children,
}: {
    title: string;
    index?: number;
    tone?: 'default' | 'danger';
    children: ReactNode;
}) {
    return (
        <section className="stagger-item space-y-2" style={{ '--i': index } as CSSProperties}>
            <h2
                className={cn(
                    'px-1 text-[11px] font-bold uppercase tracking-[0.14em]',
                    tone === 'danger' ? 'text-destructive/80' : 'text-muted-foreground',
                )}
            >
                {title}
            </h2>
            <div
                className={cn(
                    'overflow-hidden rounded-2xl border bg-card/30',
                    tone === 'danger' ? 'border-destructive/25' : 'border-border',
                )}
            >
                {children}
            </div>
        </section>
    );
}

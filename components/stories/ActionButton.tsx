'use client';

import React from 'react';
import { LucideIcon } from 'lucide-react';
import { Burst } from '@/components/motion/client';

interface ActionButtonProps {
    icon: LucideIcon;
    label?: string;
    active?: boolean;
    onClick?: () => void;
    ariaLabel?: string;
    /** Engagement burst counter (useEngagement); celebrates each new like/bookmark. */
    burst?: number;
}

export const ActionButton = React.memo(function ActionButton({
    icon: Icon,
    label,
    active,
    onClick,
    ariaLabel,
    burst = 0,
}: ActionButtonProps) {
    return (
        <button
            onClick={onClick}
            aria-label={ariaLabel || (label ? `${label}` : 'Action')}
            className={`
                h-10 w-10 flex items-center justify-center rounded-full transition-[color,background-color,scale] duration-300 ease-out-expo active:scale-90 group relative
                ${active ? 'text-primary bg-primary/10' : 'text-muted-foreground hover:text-foreground hover:bg-card'}
            `}
        >
            <Burst count={burst} active={!!active} className="text-[16px]">
                <Icon
                    className={`h-5 w-5 transition-[scale] duration-500 ease-spring group-hover:scale-110 ${active ? 'fill-current' : ''}`}
                />
            </Burst>
            {label && (
                <span className="absolute left-12 bg-card border border-border/60 px-2 py-1 rounded text-xs text-foreground opacity-0 -translate-x-1 group-hover:opacity-100 group-hover:translate-x-0 transition-[opacity,translate] duration-300 ease-out-expo whitespace-nowrap z-50 pointer-events-none">
                    {label}
                </span>
            )}
        </button>
    );
});

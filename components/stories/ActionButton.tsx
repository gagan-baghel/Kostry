'use client';

import React from 'react';
import { LucideIcon } from 'lucide-react';

interface ActionButtonProps {
    icon: LucideIcon;
    label?: string;
    active?: boolean;
    onClick?: () => void;
    ariaLabel?: string;
}

export const ActionButton = React.memo(function ActionButton({ icon: Icon, label, active, onClick, ariaLabel }: ActionButtonProps) {
    return (
        <button
            onClick={onClick}
            aria-label={ariaLabel || (label ? `${label}` : 'Action')}
            className={`
                h-10 w-10 flex items-center justify-center rounded-full transition-all duration-300 group relative
                ${active ? 'text-primary bg-primary/10' : 'text-muted-foreground hover:text-foreground hover:bg-card'}
            `}
        >
            <Icon className={`h-5 w-5 ${active ? 'fill-current' : ''}`} />
            {label && (
                <span className="absolute left-12 bg-card border border-border/60 px-2 py-1 rounded text-xs text-foreground opacity-0 group-hover:opacity-100 transition-opacity whitespace-nowrap z-50 pointer-events-none">
                    {label}
                </span>
            )}
        </button>
    );
});

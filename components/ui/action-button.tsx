import * as React from 'react';
import { cn } from '@/lib/utils';
import { LucideIcon } from 'lucide-react';

/** Props for ActionButton component */
export interface ActionButtonProps {
    /** Lucide icon component */
    icon: LucideIcon;
    /** Optional label text */
    label?: string;
    /** Whether the button is in active state */
    active?: boolean;
    /** Click handler */
    onClick?: () => void;
    /** Optional className for additional styling */
    className?: string;
    /** Accessible label for screen readers */
    'aria-label'?: string;
}

/**
 * Reusable action button for engagement actions (like, bookmark, share, etc.)
 * Used in chapter readers, sidebars, and mobile action bars
 */
export function ActionButton({
    icon: Icon,
    label,
    active,
    onClick,
    className,
    'aria-label': ariaLabel,
}: ActionButtonProps) {
    return (
        <button
            onClick={onClick}
            className={cn(
                'flex items-center gap-1.5 px-2.5 py-1.5 rounded-full',
                'text-sm transition-colors',
                active
                    ? 'bg-primary/10 text-primary'
                    : 'text-muted-foreground hover:bg-muted hover:text-foreground',
                className
            )}
            aria-label={ariaLabel}
        >
            <Icon className={cn('h-4 w-4', active && 'fill-current')} />
            {label && <span className="text-xs font-medium">{label}</span>}
        </button>
    );
}

/** Props for ActionGroup component */
export interface ActionGroupProps {
    children: React.ReactNode;
    className?: string;
}

/**
 * Container for grouping action buttons with consistent styling
 */
export function ActionGroup({ children, className }: ActionGroupProps) {
    return (
        <div className={cn('flex items-center gap-1', className)}>
            {children}
        </div>
    );
}

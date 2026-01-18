'use client';

import { LucideIcon } from 'lucide-react';

interface ActionButtonProps {
    icon: LucideIcon;
    label?: string;
    active?: boolean;
    onClick?: () => void;
}

export function ActionButton({ icon: Icon, label, active, onClick }: ActionButtonProps) {
    return (
        <button
            onClick={onClick}
            className={`
                h-10 w-10 flex items-center justify-center rounded-full transition-all duration-300 group relative
                ${active ? 'text-amber-500 bg-amber-500/10' : 'text-white/40 hover:text-white hover:bg-white/10'}
            `}
        >
            <Icon className={`h-5 w-5 ${active ? 'fill-current' : ''}`} />
            {label && (
                <span className="absolute left-12 bg-black border border-white/10 px-2 py-1 rounded text-xs text-white opacity-0 group-hover:opacity-100 transition-opacity whitespace-nowrap z-50 pointer-events-none">
                    {label}
                </span>
            )}
        </button>
    );
}

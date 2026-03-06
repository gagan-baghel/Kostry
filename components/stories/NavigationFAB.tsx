'use client';

import React from 'react';
import { GitBranch } from 'lucide-react';

interface NavigationFABProps {
    onClick: () => void;
    branchCount?: number;
}

export const NavigationFAB = React.memo(function NavigationFAB({ onClick, branchCount = 0 }: NavigationFABProps) {
    return (
        <button
            onClick={onClick}
            className="
                sm:hidden fixed bottom-[88px] right-4 z-[50]
                h-14 w-14 rounded-full 
                bg-amber-500 hover:bg-amber-600 
                text-black
                shadow-lg shadow-amber-500/20
                flex items-center justify-center
                transition-all duration-200
                active:scale-95
                hover:shadow-xl hover:shadow-amber-500/30
            "
            aria-label={`Open navigation${branchCount > 0 ? ` (${branchCount} path${branchCount > 1 ? 'es' : ''} available)` : ''}`}
        >
            <GitBranch className="h-6 w-6" />

            {/* Badge for next options count */}
            {branchCount > 0 && (
                <div className="absolute -top-1 -right-1 h-5 w-5 rounded-full bg-red-500 border-2 border-background flex items-center justify-center">
                    <span className="text-[10px] font-bold text-white">
                        {branchCount > 9 ? '9+' : branchCount}
                    </span>
                </div>
            )}
        </button>
    );
});

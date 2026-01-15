'use client';

import { Menu } from 'lucide-react';
import { Button } from '@/components/ui/button';

interface MobileMenuButtonProps {
    onClick: () => void;
}

export function MobileMenuButton({ onClick }: MobileMenuButtonProps) {
    return (
        <Button
            variant="ghost"
            size="icon"
            className="sm:hidden rounded-full h-8 w-8"
            onClick={onClick}
        >
            <Menu className="h-6 w-6" />
        </Button>
    );
}

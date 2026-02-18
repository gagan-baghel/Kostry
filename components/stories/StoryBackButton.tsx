'use client';

import { useCallback } from 'react';
import { useRouter } from 'next/navigation';
import { ArrowLeft } from 'lucide-react';
import { Button } from '@/components/ui/button';

type StoryBackButtonProps = {
    fallbackHref?: string;
    ariaLabel?: string;
};

export function StoryBackButton({
    fallbackHref = '/explore',
    ariaLabel = 'Go back',
}: StoryBackButtonProps) {
    const router = useRouter();

    const onBack = useCallback(() => {
        if (typeof window !== 'undefined' && window.history.length > 1) {
            router.back();
            return;
        }
        router.push(fallbackHref);
    }, [fallbackHref, router]);

    return (
        <Button
            variant="ghost"
            size="icon"
            className="rounded-full h-8 w-8 sm:h-9 sm:w-9"
            onClick={onBack}
            aria-label={ariaLabel}
        >
            <ArrowLeft className="h-4 w-4 sm:h-5 sm:w-5" />
        </Button>
    );
}


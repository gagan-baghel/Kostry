'use client';

import { useEffect } from 'react';

export function PWARegistration() {
    useEffect(() => {
        if (process.env.NODE_ENV !== 'production') return;
        if (!('serviceWorker' in navigator)) return;

        const registerServiceWorker = async () => {
            try {
                await navigator.serviceWorker.register('/sw.js', { scope: '/' });
            } catch (error) {
                console.error('Service worker registration failed:', error);
            }
        };

        registerServiceWorker();
    }, []);

    return null;
}


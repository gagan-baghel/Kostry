'use client';

import { useEffect } from 'react';

/**
 * Performance optimization component that adds resource hints
 * to improve page load performance by preconnecting to external domains
 * and preloading critical resources.
 */
export function PerformanceOptimizations() {
    useEffect(() => {
        // Add preconnect for external domains
        const preconnects = [
            'https://fonts.googleapis.com',
            'https://fonts.gstatic.com',
        ];

        preconnects.forEach(href => {
            const link = document.createElement('link');
            link.rel = 'preconnect';
            link.href = href;
            link.crossOrigin = 'anonymous';
            document.head.appendChild(link);
        });

        // Add DNS prefetch for API calls (if using external API)
        const dnsPrefetch = document.createElement('link');
        dnsPrefetch.rel = 'dns-prefetch';
        dnsPrefetch.href = window.location.origin;
        document.head.appendChild(dnsPrefetch);
    }, []);

    return null;
}

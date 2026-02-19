import type { MetadataRoute } from 'next';
import { appMetadata, themeMetadata } from '@/lib/theme/branding';

export default function manifest(): MetadataRoute.Manifest {
    return {
        name: appMetadata.name,
        short_name: appMetadata.name,
        description: appMetadata.description,
        start_url: '/',
        scope: '/',
        display: 'standalone',
        background_color: themeMetadata.backgroundColor,
        theme_color: themeMetadata.themeColor,
        lang: 'en',
        icons: [
            {
                src: '/icon-192.png',
                sizes: '192x192',
                type: 'image/png',
                purpose: 'any',
            },
            {
                src: '/icon-512.png',
                sizes: '512x512',
                type: 'image/png',
                purpose: 'any',
            },
            {
                src: '/icon-maskable-192.png',
                sizes: '192x192',
                type: 'image/png',
                purpose: 'maskable',
            },
            {
                src: '/icon-maskable-512.png',
                sizes: '512x512',
                type: 'image/png',
                purpose: 'maskable',
            },
            {
                src: '/apple-icon.png',
                sizes: '180x180',
                type: 'image/png',
            },
        ],
    };
}

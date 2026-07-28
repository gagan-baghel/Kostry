import type { Metadata, Viewport } from 'next'
import { Geist, Geist_Mono } from 'next/font/google'
import { AppProviders } from '@/components/providers/AppProviders'
import { PWARegistration } from '@/components/providers/PWARegistration'
import { appMetadata, themeMetadata } from '@/lib/theme/branding'
import { getSiteUrl } from '@/lib/site'
import './globals.css'

const geistSans = Geist({
    variable: "--font-geist-sans",
    subsets: ["latin"],
    display: 'swap',
    preload: true,
    adjustFontFallback: true,
});

const geistMono = Geist_Mono({
    variable: "--font-geist-mono",
    subsets: ["latin"],
    display: 'swap',
    preload: true,
    adjustFontFallback: true,
});

export const metadata: Metadata = {
    // Without metadataBase, Next resolves every relative metadata URL against
    // localhost and warns at build time — which is why the story page's relative
    // canonical shipped as href="/stories/..." instead of an absolute URL.
    metadataBase: new URL(getSiteUrl()),
    title: appMetadata.title,
    description: appMetadata.description,
    manifest: '/manifest.webmanifest',
    icons: {
        icon: [
            { url: '/favicon.ico', sizes: 'any' },
            { url: '/favicon-32x32.png', sizes: '32x32', type: 'image/png' },
            { url: '/favicon-16x16.png', sizes: '16x16', type: 'image/png' },
            { url: '/icon-192.png', sizes: '192x192', type: 'image/png' },
            { url: '/icon-512.png', sizes: '512x512', type: 'image/png' },
        ],
        apple: [
            { url: '/apple-icon.png', sizes: '180x180', type: 'image/png' },
        ],
        shortcut: ['/favicon.ico', '/icon-192.png'],
    },
    appleWebApp: {
        capable: true,
        statusBarStyle: 'black-translucent',
        title: appMetadata.name,
    },
}

export const viewport: Viewport = {
    themeColor: themeMetadata.themeColor,
    width: 'device-width',
    initialScale: 1,
}

export default function RootLayout({
    children,
}: Readonly<{
    children: React.ReactNode
}>) {
    return (
        <html lang="en" className="dark" style={{ colorScheme: 'dark' }} suppressHydrationWarning>
            <body className={`${geistSans.variable} ${geistMono.variable} font-sans antialiased bg-background text-foreground`} suppressHydrationWarning>
                <PWARegistration />
                <AppProviders>
                    {children}
                </AppProviders>
            </body>
        </html>
    )
}

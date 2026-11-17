import type { Metadata, Viewport } from 'next';
import { Geist, Geist_Mono } from 'next/font/google';
import { AppProviders } from '@/components/providers/AppProviders';
import { PWARegistration } from '@/components/providers/PWARegistration';
import { AppShell } from '@/components/layout/AppShell';
import { appMetadata, themeMetadata } from '@/lib/theme/branding';
import { getSiteUrl } from '@/lib/site';
import { safeJsonLd } from '@/lib/utils/json-ld';
import { siteEntityGraph } from '@/lib/seo/schema';
import './globals.css';
import { AUTH_HINT_SCRIPT, hintCss } from '@/lib/client/auth-hint';
import { EARLY_ERROR_REPORTER_SCRIPT } from '@/lib/client-errors';

const geistSans = Geist({
    variable: '--font-geist-sans',
    subsets: ['latin'],
    display: 'swap',
    preload: true,
    adjustFontFallback: true,
});

const geistMono = Geist_Mono({
    variable: '--font-geist-mono',
    subsets: ['latin'],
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
    // Defaults for every page that doesn't set its own. The image comes from
    // app/opengraph-image.tsx. No `url` here on purpose: an inherited og:url
    // would point every page's preview at the home page.
    openGraph: {
        type: 'website',
        siteName: appMetadata.name,
        locale: 'en_US',
        title: appMetadata.title,
        description: appMetadata.description,
    },
    twitter: {
        card: 'summary_large_image',
        title: appMetadata.title,
        description: appMetadata.description,
    },
    manifest: '/manifest.webmanifest',
    icons: {
        icon: [
            { url: '/favicon.ico', sizes: 'any' },
            { url: '/favicon-32x32.png', sizes: '32x32', type: 'image/png' },
            { url: '/favicon-16x16.png', sizes: '16x16', type: 'image/png' },
            { url: '/icon-192.png', sizes: '192x192', type: 'image/png' },
            { url: '/icon-512.png', sizes: '512x512', type: 'image/png' },
        ],
        apple: [{ url: '/apple-icon.png', sizes: '180x180', type: 'image/png' }],
        shortcut: ['/favicon.ico', '/icon-192.png'],
    },
    appleWebApp: {
        capable: true,
        statusBarStyle: 'black-translucent',
        title: appMetadata.name,
    },
    alternates: {
        types: {
            'application/rss+xml': [{ url: '/feed.xml', title: 'Kostry — new chapters' }],
        },
    },
    // Site-ownership tokens for the webmaster consoles. Env-driven so the
    // values are set once per environment rather than committed, and so the
    // tags simply do not render until a console is actually being set up.
    // Bing's console is what feeds Copilot, so it is worth claiming alongside
    // Google's.
    verification: {
        google: process.env.GOOGLE_SITE_VERIFICATION || undefined,
        other: process.env.BING_SITE_VERIFICATION ? { 'msvalidate.01': process.env.BING_SITE_VERIFICATION } : undefined,
    },
};

export const viewport: Viewport = {
    themeColor: themeMetadata.themeColor,
    width: 'device-width',
    initialScale: 1,
};

export default function RootLayout({
    children,
}: Readonly<{
    children: React.ReactNode;
}>) {
    return (
        <html lang="en" className="dark" style={{ colorScheme: 'dark' }} suppressHydrationWarning>
            <head>
                {/* Before first paint: signed in or not, from the readable hint
                    cookie (kept in sync by proxy.ts). Until the session check
                    finishes, components render both variants and this injects
                    the <style> that shows the matching one (lib/client/auth-hint.ts
                    explains why a <style>, not an attribute on <html>). */}
                {/* First: report uncaught browser errors, hydration failures included (lib/client-errors.ts). */}
                <script dangerouslySetInnerHTML={{ __html: EARLY_ERROR_REPORTER_SCRIPT }} />
                <script dangerouslySetInnerHTML={{ __html: AUTH_HINT_SCRIPT }} />
                {/* No JavaScript (and so no hint): signed out. */}
                <noscript>
                    <style>{hintCss(false)}</style>
                </noscript>
            </head>
            <body
                className={`${geistSans.variable} ${geistMono.variable} font-sans antialiased bg-background text-foreground`}
                suppressHydrationWarning
            >
                {/* Root entity graph, emitted on every page.
                    Kostry previously appeared nowhere on its own site as a typed,
                    named thing — only as a title-tag string. Without a root
                    Organization/WebSite node there is nothing for stories,
                    chapters and authors to attach to, and no way to tell the
                    product apart from the ordinary Polish/Czech word "kostry". */}
                <script
                    type="application/ld+json"
                    dangerouslySetInnerHTML={{ __html: safeJsonLd(siteEntityGraph()) }}
                />
                <PWARegistration />
                <AppProviders>
                    <AppShell>{children}</AppShell>
                </AppProviders>
            </body>
        </html>
    );
}

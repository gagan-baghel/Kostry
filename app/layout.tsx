import type { Metadata, Viewport } from 'next'
import { Geist, Geist_Mono } from 'next/font/google'
import dynamic from 'next/dynamic'
import { AppProviders } from '@/components/providers/AppProviders'
import { appMetadata, themeMetadata } from '@/lib/theme/branding'
import { ClerkProvider, SignInButton, SignUpButton, SignedIn, SignedOut, UserButton } from '@clerk/nextjs'
import './globals.css'

// PERFORMANCE: Dynamic imports for non-critical components to reduce initial bundle size
// Note: In server components, we can't use ssr: false, but dynamic import still helps with code splitting
const Analytics = dynamic(() => import('@vercel/analytics/next').then(m => ({ default: m.Analytics })))
const PerformanceOptimizations = dynamic(() => import('@/components/PerformanceOptimizations').then(m => ({ default: m.PerformanceOptimizations })))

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
    title: appMetadata.title,
    description: appMetadata.description,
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
        <ClerkProvider>
            <html lang="en" className="dark" style={{ colorScheme: 'dark' }} suppressHydrationWarning>
                <body className={`${geistSans.variable} ${geistMono.variable} font-sans antialiased bg-background text-foreground`} suppressHydrationWarning>
                    <div className="hidden">
                        <SignedOut>
                            <SignInButton />
                            <SignUpButton />
                        </SignedOut>
                        <SignedIn>
                            <UserButton />
                        </SignedIn>
                    </div>
                    <AppProviders>
                        {children}
                    </AppProviders>
                </body>
                {/* PERFORMANCE: Load non-critical scripts after body to prevent render blocking */}
                <PerformanceOptimizations />
                <Analytics />
            </html>
        </ClerkProvider>
    )
}

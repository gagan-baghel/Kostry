import type { Metadata, Viewport } from 'next'
import { Geist, Geist_Mono } from 'next/font/google'
import { Analytics } from '@vercel/analytics/next'
import { AppProviders } from '@/components/providers/AppProviders'
import { PerformanceOptimizations } from '@/components/PerformanceOptimizations'
import { appMetadata, themeMetadata } from '@/lib/theme/branding'
import './globals.css'

const geistSans = Geist({
    variable: "--font-geist-sans",
    subsets: ["latin"],
    display: 'swap',
    preload: true,
});

const geistMono = Geist_Mono({
    variable: "--font-geist-mono",
    subsets: ["latin"],
    display: 'swap',
    preload: true,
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
        <html lang="en" className="dark" style={{ colorScheme: 'dark' }} suppressHydrationWarning>
            <body className={`${geistSans.variable} ${geistMono.variable} font-sans antialiased bg-background text-foreground`} suppressHydrationWarning>
                <AppProviders>
                    {children}
                </AppProviders>
                <PerformanceOptimizations />
                <Analytics />
            </body>
        </html>
    )
}

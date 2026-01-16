import type { Metadata, Viewport } from 'next'
import { Geist, Geist_Mono } from 'next/font/google'
import { Analytics } from '@vercel/analytics/next'
import { AuthProvider } from '@/lib/contexts/AuthContext'
import { FollowProvider } from '@/lib/contexts/FollowContext'
import { MobileMenuProvider } from '@/components/layout/MobileMenu'
import { ErrorBoundary } from '@/components/ErrorBoundary'
import { QueryProvider } from '@/components/providers/QueryProvider'
import './globals.css'

const geistSans = Geist({
    variable: "--font-geist-sans",
    subsets: ["latin"],
});

const geistMono = Geist_Mono({
    variable: "--font-geist-mono",
    subsets: ["latin"],
});

export const metadata: Metadata = {
    title: 'Kostry - Collaborative Storytelling',
    description: 'Where every reader becomes a co-author. Create, branch, and explore stories together.',
}

export const viewport: Viewport = {
    themeColor: '#000000',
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
                <ErrorBoundary>
                    <QueryProvider>
                        <AuthProvider>
                            <FollowProvider>
                                <MobileMenuProvider>
                                    {children}
                                </MobileMenuProvider>
                            </FollowProvider>
                        </AuthProvider>
                    </QueryProvider>
                </ErrorBoundary>
                <Analytics />
            </body>
        </html>
    )
}

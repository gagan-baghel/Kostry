import type { Metadata, Viewport } from 'next'
import { Geist, Geist_Mono } from 'next/font/google'
import { AppProviders } from '@/components/providers/AppProviders'
import { ClerkClientElements } from '@/components/providers/ClerkClientElements'
import { appMetadata, themeMetadata } from '@/lib/theme/branding'
import { ClerkProvider } from '@clerk/nextjs'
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
        <ClerkProvider signInUrl="/login" signUpUrl="/signup">
            <html lang="en" className="dark" style={{ colorScheme: 'dark' }} suppressHydrationWarning>
                <body className={`${geistSans.variable} ${geistMono.variable} font-sans antialiased bg-background text-foreground`} suppressHydrationWarning>
                    <ClerkClientElements />
                    <AppProviders>
                        {children}
                    </AppProviders>
                </body>
            </html>
        </ClerkProvider>
    )
}

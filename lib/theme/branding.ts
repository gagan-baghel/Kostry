/**
 * Branding Configuration
 * 
 * Centralized branding assets and metadata for the application.
 */

// =============================================================================
// APP METADATA
// =============================================================================

export const appMetadata = {
    /** Application name */
    name: 'Kostry',

    /** Full application title */
    title: 'Kostry - Collaborative Storytelling',

    /** Application tagline */
    tagline: 'Where every reader becomes a co-author',

    /** Application description */
    description: 'Where every reader becomes a co-author. Create, branch, and explore stories together.',
} as const;

// =============================================================================
// LOGO ASSETS
// =============================================================================

/**
 * Logo asset paths relative to /public directory
 */
export const logoAssets = {
    /** SVG icon (primary) */
    icon: '/icon.svg',

    /** Dark mode icon (32x32) */
    iconDark: '/icon-dark-32x32.png',

    /** Light mode icon (32x32) */
    iconLight: '/icon-light-32x32.png',

    /** Apple touch icon */
    appleIcon: '/apple-icon.png',

    /** Placeholder logo SVG */
    placeholderSvg: '/placeholder-logo.svg',

    /** Placeholder logo PNG */
    placeholderPng: '/placeholder-logo.png',
} as const;

// =============================================================================
// PLACEHOLDER ASSETS
// =============================================================================

/**
 * Placeholder asset paths for fallback content
 */
export const placeholderAssets = {
    /** Default user avatar */
    user: '/placeholder-user.jpg',

    /** Default image placeholder */
    image: '/placeholder.jpg',

    /** SVG placeholder */
    imageSvg: '/placeholder.svg',
} as const;

// =============================================================================
// THEME METADATA
// =============================================================================

/**
 * Theme configuration for viewport and system preferences
 */
export const themeMetadata = {
    /** Theme color for browser chrome (mobile address bar, etc.) */
    themeColor: '#000000',

    /** Default color scheme */
    colorScheme: 'dark' as const,

    /** Background color for app manifest */
    backgroundColor: '#000000',
} as const;

// =============================================================================
// SOCIAL / SEO
// =============================================================================

/**
 * Social media and SEO configuration
 */
export const socialConfig = {
    /** Open Graph image dimensions */
    ogImage: {
        width: 1200,
        height: 630,
    },

    /** Twitter card type */
    twitterCard: 'summary_large_image' as const,
} as const;

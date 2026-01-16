/**
 * Typography System
 * 
 * Centralized typography configuration for fonts, sizes, and weights.
 */

// =============================================================================
// FONT FAMILIES
// =============================================================================

export const fontFamilies = {
    /** Primary sans-serif font - Geist for UI elements */
    sans: "'Geist', 'Geist Fallback', -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif",

    /** Serif font - for story content and literary text */
    serif: "'Georgia', 'Garamond', 'Times New Roman', serif",

    /** Monospace font - for code and technical content */
    mono: "'Geist Mono', 'Geist Mono Fallback', 'SF Mono', Monaco, 'Consolas', monospace",
} as const;

/**
 * CSS variable references for font families
 */
export const cssFonts = {
    sans: 'var(--font-sans)',
    serif: 'var(--font-serif)',
    mono: 'var(--font-mono)',
} as const;

// =============================================================================
// FONT SIZES
// =============================================================================

export const fontSizes = {
    xs: '0.75rem',     // 12px
    sm: '0.875rem',    // 14px
    base: '1rem',      // 16px
    lg: '1.125rem',    // 18px
    xl: '1.25rem',     // 20px
    '2xl': '1.5rem',   // 24px
    '3xl': '1.875rem', // 30px
    '4xl': '2.25rem',  // 36px
    '5xl': '3rem',     // 48px
} as const;

/**
 * Mobile-optimized font sizes (approximately 12% smaller)
 */
export const fontSizesMobile = {
    xs: '0.688rem',    // 11px
    sm: '0.813rem',    // 13px
    base: '0.875rem',  // 14px
    lg: '1rem',        // 16px
    xl: '1.125rem',    // 18px
    '2xl': '1.375rem', // 22px
    '3xl': '1.75rem',  // 28px
} as const;

// =============================================================================
// LINE HEIGHTS
// =============================================================================

export const lineHeights = {
    none: '1',
    tight: '1.25',
    snug: '1.375',
    normal: '1.5',
    relaxed: '1.625',
    loose: '2',
} as const;

/**
 * Mobile-optimized line heights (tighter for density)
 */
export const lineHeightsMobile = {
    tight: '1.2',
    snug: '1.3',
    normal: '1.4',
    relaxed: '1.5',
} as const;

// =============================================================================
// FONT WEIGHTS
// =============================================================================

export const fontWeights = {
    thin: '100',
    extralight: '200',
    light: '300',
    normal: '400',
    medium: '500',
    semibold: '600',
    bold: '700',
    extrabold: '800',
    black: '900',
} as const;

// =============================================================================
// LETTER SPACING
// =============================================================================

export const letterSpacing = {
    tighter: '-0.05em',
    tight: '-0.025em',
    normal: '0em',
    wide: '0.025em',
    wider: '0.05em',
    widest: '0.1em',
} as const;

// =============================================================================
// TYPOGRAPHY PRESETS
// =============================================================================

/**
 * Pre-composed typography styles for common use cases
 */
export const typographyPresets = {
    /** Story body text - optimized for reading */
    storyText: {
        fontFamily: fontFamilies.serif,
        fontSize: fontSizes.base,
        lineHeight: lineHeights.relaxed,
        fontWeight: fontWeights.normal,
    },

    /** Heading large */
    headingLg: {
        fontFamily: fontFamilies.sans,
        fontSize: fontSizes['2xl'],
        lineHeight: lineHeights.tight,
        fontWeight: fontWeights.bold,
    },

    /** Heading small */
    headingSm: {
        fontFamily: fontFamilies.sans,
        fontSize: fontSizes.lg,
        lineHeight: lineHeights.snug,
        fontWeight: fontWeights.semibold,
    },

    /** Caption/label text */
    caption: {
        fontFamily: fontFamilies.sans,
        fontSize: fontSizes.xs,
        lineHeight: lineHeights.normal,
        fontWeight: fontWeights.medium,
        letterSpacing: letterSpacing.wide,
    },

    /** Code/monospace text */
    code: {
        fontFamily: fontFamilies.mono,
        fontSize: fontSizes.sm,
        lineHeight: lineHeights.normal,
    },
} as const;

/**
 * Spacing System
 * 
 * Centralized spacing tokens for consistent layout and whitespace.
 */

import { spacing as primitiveSpacing } from './tokens';

// Re-export primitive spacing scale with a unique name
export const spacingScale = primitiveSpacing;

// Also export as an alias for backwards compatibility

// =============================================================================
// LAYOUT SPACING
// =============================================================================

/**
 * Layout-specific spacing tokens for common patterns
 */
export const layoutSpacing = {
    /** Page content horizontal padding */
    contentPadding: {
        mobile: '1rem',      // 16px
        tablet: '1.5rem',    // 24px
        desktop: '2rem',     // 32px
    },

    /** Section vertical spacing */
    sectionGap: {
        sm: '1.5rem',        // 24px
        md: '2rem',          // 32px
        lg: '3rem',          // 48px
    },

    /** Card internal padding */
    cardPadding: {
        sm: '0.75rem',       // 12px
        md: '1rem',          // 16px
        lg: '1.5rem',        // 24px
    },

    /** Form element spacing */
    formGap: {
        sm: '0.5rem',        // 8px
        md: '1rem',          // 16px
        lg: '1.5rem',        // 24px
    },

    /** Inline element gap */
    inlineGap: {
        xs: '0.25rem',       // 4px
        sm: '0.5rem',        // 8px
        md: '0.75rem',       // 12px
        lg: '1rem',          // 16px
    },
} as const;

// =============================================================================
// MOBILE-SPECIFIC SPACING
// =============================================================================

/**
 * Mobile-optimized spacing values
 */
export const mobileSpacing = {
    /** Bottom navigation height + safe area */
    bottomNavHeight: '5rem',  // 80px

    /** Safe area insets */
    safeArea: {
        top: 'env(safe-area-inset-top)',
        bottom: 'env(safe-area-inset-bottom)',
        left: 'env(safe-area-inset-left)',
        right: 'env(safe-area-inset-right)',
    },

    /** Compact padding for mobile cards/sections */
    compact: {
        x: '0.75rem',        // 12px
        y: '0.5rem',         // 8px
    },

    /** Touch-friendly minimum sizes */
    touchTarget: {
        min: '44px',
        comfortable: '48px',
    },
} as const;

// =============================================================================
// CONTAINER WIDTHS
// =============================================================================

/**
 * Max-width constraints for content containers
 */
export const containerWidths = {
    xs: '20rem',           // 320px
    sm: '24rem',           // 384px
    md: '28rem',           // 448px
    lg: '32rem',           // 512px
    xl: '36rem',           // 576px
    '2xl': '42rem',        // 672px
    '3xl': '48rem',        // 768px
    '4xl': '56rem',        // 896px
    '5xl': '64rem',        // 1024px
    '6xl': '72rem',        // 1152px
    '7xl': '80rem',        // 1280px
    full: '100%',
} as const;

// =============================================================================
// BREAKPOINTS
// =============================================================================

/**
 * Responsive breakpoints (matches Tailwind defaults)
 */
export const breakpoints = {
    sm: '640px',
    md: '768px',
    lg: '1024px',
    xl: '1280px',
    '2xl': '1536px',
} as const;

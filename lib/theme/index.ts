/**
 * Theme System - Main Export
 * 
 * This is the single import point for all theme-related tokens and configuration.
 * 
 * Usage:
 * import { theme } from '@/lib/theme';
 * 
 * // Access tokens
 * theme.colors.raw.primary
 * theme.typography.fontFamilies.sans
 * theme.spacing.layoutSpacing.contentPadding
 * theme.branding.appMetadata.name
 */

// Token exports
export * from './tokens';
export * from './colors';
export * from './typography';
export * from './spacing';
export * from './branding';

// Import for unified theme object
import { colorPrimitives, spacing as spacingTokens, borderRadius, shadows, transitions, zIndex } from './tokens';
import { cssColors, rawColors, withOpacity } from './colors';
import { fontFamilies, cssFonts, fontSizes, fontSizesMobile, lineHeights, lineHeightsMobile, fontWeights, letterSpacing, typographyPresets } from './typography';
import { spacingScale, layoutSpacing, mobileSpacing, containerWidths, breakpoints } from './spacing';
import { appMetadata, logoAssets, placeholderAssets, themeMetadata, socialConfig } from './branding';

/**
 * Unified theme object for convenient access to all tokens
 */
export const theme = {
    colors: {
        primitives: colorPrimitives,
        css: cssColors,
        raw: rawColors,
        withOpacity,
    },

    typography: {
        fontFamilies,
        cssFonts,
        fontSizes,
        fontSizesMobile,
        lineHeights,
        lineHeightsMobile,
        fontWeights,
        letterSpacing,
        presets: typographyPresets,
    },

    spacing: {
        scale: spacingScale,
        layout: layoutSpacing,
        mobile: mobileSpacing,
        containers: containerWidths,
        breakpoints,
    },

    borders: {
        radius: borderRadius,
    },

    effects: {
        shadows,
        transitions,
    },

    zIndex,

    branding: {
        app: appMetadata,
        logos: logoAssets,
        placeholders: placeholderAssets,
        theme: themeMetadata,
        social: socialConfig,
    },
} as const;

export default theme;

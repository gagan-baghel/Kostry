// Fail the production build when the target database is ambiguous.
//
// lib/mongodb.ts also refuses to resolve a name in production, but throwing
// there is not enough on its own: during `next build` those throws happen
// inside individual static-generation data fetches, where Next catches them.
// The build then exits 0 having produced hollow pages — empty genre hubs, an
// empty sitemap — which is a worse outcome than a warning, because it looks
// like success. Checking once here aborts before any page is generated, and a
// failed build on Vercel simply leaves the previous deployment serving.
// `next build` sets NODE_ENV=production for EVERY build — preview deployments
// and local `npm run build` included — so NODE_ENV is the wrong question to ask
// here. On Vercel, VERCEL_ENV is the one that distinguishes a real production
// deployment from a preview; off Vercel there is no such signal, so NODE_ENV
// remains the fallback. Same predicate as `isProductionDeployment` in
// lib/mongodb.ts, duplicated only because this file is loaded before the app
// bundle exists and cannot import from it.
const isProductionDeployment = process.env.VERCEL_ENV
  ? process.env.VERCEL_ENV === 'production'
  : process.env.NODE_ENV === 'production';

if (isProductionDeployment && !process.env.MONGODB_DB?.trim()) {
  throw new Error(
    'MONGODB_DB must be set for a production build. Without it Mongoose falls ' +
    "back to the database literally named 'test'. Set it to the database that " +
    'already holds your data — verify against the cluster first, because a new ' +
    'name points the deployment at an empty database.'
  );
}

/** @type {import('next').NextConfig} */
const nextConfig = {
  async headers() {
    const isProd = process.env.NODE_ENV === 'production';
    const baseCsp = [
      "default-src 'self'",
      "base-uri 'self'",
      "object-src 'none'",
      "frame-ancestors 'none'",
      "form-action 'self'",
      "img-src 'self' data: blob: https:",
      "font-src 'self' data: https:",
      // Google's sign-in button loads its own stylesheet (per Google's CSP guidance).
      "style-src 'self' 'unsafe-inline' https://accounts.google.com/gsi/style",
      // unsafe-eval is only needed in development for webpack HMR; drop it in production.
      // Vercel Analytics loads a debug script from va.vercel-scripts.com in
      // development only; in production it is served from /_vercel (same origin).
      isProd
        ? "script-src 'self' 'unsafe-inline' https://accounts.google.com"
        : "script-src 'self' 'unsafe-inline' 'unsafe-eval' https://accounts.google.com https://va.vercel-scripts.com",
      "connect-src 'self' https://accounts.google.com https://vitals.vercel-insights.com https://*.vercel-insights.com",
      "frame-src 'self' https://accounts.google.com",
      "worker-src 'self' blob:",
      ...(isProd ? ["upgrade-insecure-requests"] : []),
    ];
    const csp = baseCsp.join('; ');

    return [
      {
        source: '/(.*)',
        headers: [
          { key: 'Content-Security-Policy', value: csp },
          { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
          { key: 'X-Content-Type-Options', value: 'nosniff' },
          { key: 'X-Frame-Options', value: 'DENY' },
          // 'same-origin-allow-popups', NOT 'same-origin'. Google Identity
          // Services signs in with ux_mode 'popup' (components/auth/
          // GoogleSignInButton.tsx) and returns the credential by calling
          // window.opener.postMessage from accounts.google.com. Under plain
          // 'same-origin' the browser severs window.opener for a cross-origin
          // popup, so the popup authenticates and then strands on a blank
          // accounts.google.com/gsi/transform page — sign-in never completes
          // and no error is surfaced.
          //
          // This keeps the protection that matters here: other origins still
          // cannot get a handle on this window. It only preserves the opener
          // link for popups this site itself opens.
          { key: 'Cross-Origin-Opener-Policy', value: 'same-origin-allow-popups' },
          { key: 'Cross-Origin-Resource-Policy', value: 'same-origin' },
          { key: 'Permissions-Policy', value: 'camera=(), microphone=(), geolocation=(), payment=(), usb=()' },
          ...(isProd
            ? [{ key: 'Strict-Transport-Security', value: 'max-age=63072000; includeSubDomains; preload' }]
            : []),
        ],
      },
    ];
  },
  images: {
    unoptimized: false,
    formats: ['image/avif', 'image/webp'],
    deviceSizes: [640, 750, 828, 1080, 1200, 1920],
    imageSizes: [16, 32, 48, 64, 96, 128, 256, 384],
  },
  // Performance optimizations
  compiler: {
    removeConsole: process.env.NODE_ENV === 'production' ? {
      exclude: ['error', 'warn'],
    } : false,
  },

  // PERFORMANCE: Production-only optimizations
  ...(process.env.NODE_ENV === 'production' && {
    productionBrowserSourceMaps: false,
    compress: true,
  }),

  experimental: {
    // Keep pages the reader has already opened in the client router cache, so
    // back/forward and revisits are instant instead of refetched. Dynamic pages
    // default to 0s; 30s covers the typical "open a chapter, go back to the
    // list" loop without holding stale data long.
    staleTimes: {
      dynamic: 30,
      static: 300,
    },
    optimizePackageImports: [
      'lucide-react',
      '@radix-ui/react-dropdown-menu',
      '@radix-ui/react-dialog',
      '@radix-ui/react-tooltip',
      '@radix-ui/react-avatar',
      '@radix-ui/react-tabs',
      '@radix-ui/react-accordion',
      '@radix-ui/react-alert-dialog',
      '@radix-ui/react-checkbox',
      '@radix-ui/react-select',
      '@radix-ui/react-separator',
      '@radix-ui/react-slider',
      '@radix-ui/react-switch',
      '@radix-ui/react-toast',
    ],
    // PERFORMANCE: Additional optimizations for CSS and build performance
    optimizeCss: false,
    webpackBuildWorker: true,
    // PERFORMANCE: Aggressive optimizations for Speed Index
    optimizeServerReact: true,
  },

  // PERFORMANCE: Webpack optimizations for better code splitting
  webpack: (config, { isServer }) => {
    if (!isServer) {
      config.optimization = {
        ...config.optimization,
        splitChunks: {
          chunks: 'all',
          cacheGroups: {
            default: false,
            vendors: false,
            // Group React-related packages
            react: {
              name: 'react-vendor',
              test: /[\\/]node_modules[\\/](react|react-dom|scheduler)[\\/]/,
              priority: 40,
            },
            // Group Radix UI components
            radix: {
              name: 'radix-vendor',
              test: /[\\/]node_modules[\\/]@radix-ui[\\/]/,
              priority: 30,
            },
            // Group other common libraries
            lib: {
              test: /[\\/]node_modules[\\/]/,
              name(module) {
                const packageName = module.context.match(
                  /[\\/]node_modules[\\/](.*?)([\\/]|$)/
                )?.[1];
                return packageName ? `npm.${packageName.replace('@', '')}` : 'vendor';
              },
              priority: 20,
            },
            // Commons chunk for shared code
            commons: {
              name: 'commons',
              minChunks: 2,
              priority: 10,
            },
          },
        },
      };
    }
    return config;
  },

  // PERFORMANCE: Turbopack configuration (required for Next.js 16+)
  // Empty config allows webpack config to work while satisfying Turbopack requirement
  turbopack: {},
}

export default nextConfig

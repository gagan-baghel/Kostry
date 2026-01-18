/** @type {import('next').NextConfig} */
const nextConfig = {
  typescript: {
    ignoreBuildErrors: true,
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
  experimental: {
    optimizePackageImports: [
      'lucide-react',
      '@radix-ui/react-dropdown-menu',
      '@radix-ui/react-dialog',
      '@radix-ui/react-tooltip',
      '@radix-ui/react-avatar',
      '@radix-ui/react-tabs',
    ],
    // PERFORMANCE: Additional optimizations for CSS and build performance
    optimizeCss: true,
    webpackBuildWorker: true,
    // PERFORMANCE: Aggressive optimizations for Speed Index
    optimizeServerReact: true,
  },
  // PERFORMANCE: Turbopack handles bundle splitting automatically
  turbopack: {},
}

export default nextConfig

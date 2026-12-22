import type { NextConfig } from 'next';

const nextConfig: NextConfig = {
  transpilePackages: ['@krikbuzz/shared'],
  images: {
    unoptimized: true,
  },
  eslint: {
    ignoreDuringBuilds: false,
  },
  typescript: {
    ignoreBuildErrors: false,
  },
};

export default nextConfig;

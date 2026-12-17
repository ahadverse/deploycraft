import { join } from 'node:path';
import type { NextConfig } from 'next';

const apiUrl = process.env.API_URL ?? 'http://localhost:4000';

const nextConfig: NextConfig = {
  // Self-contained server for the Docker image. The trace starts at the repo root (monorepo).
  output: 'standalone',
  outputFileTracingRoot: join(__dirname, '..'),
  cacheComponents: true,
  partialPrefetching: true,
  transpilePackages: ['@deploycraft/api-client', '@deploycraft/shared', '@deploycraft/ui'],
  async rewrites() {
    return [{ source: '/api/:path*', destination: `${apiUrl}/api/:path*` }];
  },
  turbopack: {
    rules: {
      '*.css': {
        loaders: ['@tailwindcss/turbopack'],
        as: '*.css',
      },
    },
  },
};

export default nextConfig;

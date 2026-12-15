// @ts-check
import { resolve } from 'node:path';

/** @type {import('next').NextConfig} */
const nextConfig = {
  output: 'standalone',
  outputFileTracingRoot: resolve(process.cwd(), '../..'),
  experimental: {
    cpus: 2,
    proxyTimeout: 90_000,
  },
  // Document-Policy header for browser profiling
  async headers() {
    return [
      {
        source: '/:path*',
        headers: [
          {
            key: 'Document-Policy',
            value: 'js-profiling',
          },
        ],
      },
      // No other site can frame the app: a hidden frame would let it trick a
      // signed-in user into a click (approving an OAuth app, inviting a member)
      {
        source: '/:path((?!modal/[^/]+/all/?$).*)',
        headers: [
          {
            key: 'Content-Security-Policy',
            value: "frame-ancestors 'self'",
          },
          {
            key: 'X-Frame-Options',
            value: 'SAMEORIGIN',
          },
        ],
      },
      // except the payload wizard, which the public API docs embed (cloud and
      // local installs alike). Its "schedule" only shows the request body, it
      // posts nothing
      {
        source: '/modal/:style/all',
        headers: [
          {
            key: 'Content-Security-Policy',
            value: "frame-ancestors 'self' https://docs.postiz.com",
          },
        ],
      },
    ];
  },
  reactStrictMode: false,
  productionBrowserSourceMaps: false,
  async redirects() {
    return [
      {
        source: '/api/uploads/:path*',
        destination:
          process.env.STORAGE_PROVIDER === 'local' ? '/uploads/:path*' : '/404',
        permanent: true,
      },
    ];
  },
  async rewrites() {
    return [
      {
        source: '/uploads/:path*',
        destination:
          process.env.STORAGE_PROVIDER === 'local'
            ? '/api/uploads/:path*'
            : '/404',
      },
    ];
  },
};

export default nextConfig;

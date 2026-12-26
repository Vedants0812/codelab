import type { NextConfig } from 'next';

const python = 'https://cdn.jsdelivr.net/pyodide/';

const nextConfig: NextConfig = {
  headers: async () => [
    {
      source: '/py-worker.mjs',
      headers: [{
        key: 'Content-Security-Policy',
        value: `default-src 'none'; script-src 'self' ${python} 'wasm-unsafe-eval'; connect-src ${python}`,
      }],
    },
    {
      source: '/:path*',
      headers: [
        { key: 'X-Content-Type-Options', value: 'nosniff' },
        { key: 'X-Frame-Options', value: 'DENY' },
        { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
      ],
    },
  ],
  // Addresses from the first version of CodeLab.
  redirects: async () => ['/problems', '/problems/:id', '/dashboard', '/auth'].map(source => ({ source, destination: '/lab', permanent: false })),
};

export default nextConfig;

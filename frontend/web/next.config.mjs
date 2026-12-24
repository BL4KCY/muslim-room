/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  // The dev server refuses live reload from other addresses (set by `make phone`).
  allowedDevOrigins: process.env.DEV_HOST ? [process.env.DEV_HOST] : [],
  // The reset email links to GET /api/v1/auth/reset-password?token=..., which the
  // backend does not serve. The query match leaves the POST call untouched.
  async redirects() {
    return [
      {
        source: '/api/v1/auth/reset-password',
        has: [{ type: 'query', key: 'token', value: '(?<token>.*)' }],
        destination: '/?reset_token=:token',
        permanent: false,
      },
    ];
  },
  async rewrites() {
    const backendOrigin = (
      process.env.BACKEND_URL ||
      process.env.NEXT_PUBLIC_API_URL ||
      'http://localhost:8000'
    )
      .replace(/\/+$/, '')
      .replace(/\/api\/v1$/, '');
    return [
      {
        source: '/api/v1/:path*',
        destination: `${backendOrigin}/api/v1/:path*`,
      },
    ];
  },
};

export default nextConfig;

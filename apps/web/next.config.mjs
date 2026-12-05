/** @type {import('next').NextConfig} */
const nextConfig = {
  allowedDevOrigins: ['facing-icq-naturally-grill.trycloudflare.com', '*.trycloudflare.com'],
  reactCompiler: true,
  compiler: {
    removeConsole: process.env.NODE_ENV === "production",
  },
  async rewrites() {
    const gw = process.env.INTERNAL_API_GATEWAY_URL || "http://127.0.0.1:8080";
    return [
      {
        source: "/api/v1/:path*",
        destination: `${gw}/api/v1/:path*`,
      },
    ];
  },
  async redirects() {
    return [
      {
        source: "/dashboard",
        destination: "/dashboard/pharmacy",
        permanent: false,
      },
    ];
  },
};

export default nextConfig;

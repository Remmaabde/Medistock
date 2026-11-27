/** @type {import('next').NextConfig} */
const nextConfig = {
  allowedDevOrigins: ['facing-icq-naturally-grill.trycloudflare.com', '*.trycloudflare.com'],
  reactCompiler: true,
  compiler: {
    removeConsole: process.env.NODE_ENV === "production",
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

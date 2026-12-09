/** @type {import('next').NextConfig} */
const nextConfig = {
  allowedDevOrigins: ['facing-icq-naturally-grill.trycloudflare.com', '*.trycloudflare.com'],
  reactCompiler: true,
  compiler: {
    removeConsole: process.env.NODE_ENV === "production",
  },
  async rewrites() {
    // Per-service API routing (no gateway). In Kubernetes these URLs come
    // from the app-config ConfigMap at runtime; locally they default to the
    // dev ports started by infra/scripts/start-all.sh.
    const identity = process.env.IDENTITY_SERVICE_URL || "http://127.0.0.1:3001";
    const tenant = process.env.TENANT_SERVICE_URL || "http://127.0.0.1:3002";
    const catalog = process.env.CATALOG_SERVICE_URL || "http://127.0.0.1:3003";
    const inventory = process.env.INVENTORY_SERVICE_URL || "http://127.0.0.1:3004";
    const procurement = process.env.PROCUREMENT_SERVICE_URL || "http://127.0.0.1:3005";
    const sales = process.env.SALES_SERVICE_URL || "http://127.0.0.1:3006";
    const notification = process.env.NOTIFICATION_SERVICE_URL || "http://127.0.0.1:3007";
    const reporting = process.env.REPORTING_SERVICE_URL || "http://127.0.0.1:3008";
    return [
      { source: "/api/v1/auth/:path*", destination: `${identity}/api/v1/auth/:path*` },
      { source: "/api/v1/tenants/:path*", destination: `${tenant}/api/v1/tenants/:path*` },
      { source: "/api/v1/catalog/:path*", destination: `${catalog}/api/v1/catalog/:path*` },
      { source: "/api/v1/inventory/:path*", destination: `${inventory}/api/v1/inventory/:path*` },
      { source: "/api/v1/procurement/:path*", destination: `${procurement}/api/v1/procurement/:path*` },
      { source: "/api/v1/sales/:path*", destination: `${sales}/api/v1/sales/:path*` },
      { source: "/api/v1/notifications/:path*", destination: `${notification}/api/v1/notifications/:path*` },
      { source: "/api/v1/reports/:path*", destination: `${reporting}/api/v1/reports/:path*` },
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

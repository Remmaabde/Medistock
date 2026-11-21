import packageJson from "../../package.json";

export const APP_CONFIG = {
  name: "MediStock",
  version: packageJson.version,
  repository: "https://github.com/medistock/medistock",
  url: process.env.NEXT_PUBLIC_APP_URL || "http://localhost:3000",
  copyright: `© ${new Date().getFullYear()} MediStock Pharmacy Systems.`,
  meta: {
    title: "MediStock — Multi-Tenant Pharmacy Management SaaS",
    description:
      "Multi-tenant Ethiopian pharmacy management platform with FEFO batch inventory, POS, procurement, and EFDA audit trails.",
  },
};

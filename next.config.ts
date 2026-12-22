import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  output: "standalone",
  experimental: {
    serverActions: {
      allowedOrigins: ["fel-sekka-production.up.railway.app"],
      allowedForwardedHosts: ["fel-sekka-production.up.railway.app"],
    },
  },
  outputFileTracingExcludes: {
    "/api/**": ["./public/**", "./prisma/**/*.map", "**/*.test.*"],
    "/*": ["./public/**", "./prisma/**/*.map", "**/*.test.*"],
  },
  async headers() {
    return [
      {
        source: "/sw.js",
        headers: [
          { key: "Cache-Control", value: "no-cache, no-store, must-revalidate" },
          { key: "Content-Type", value: "application/javascript; charset=utf-8" },
        ],
      },
    ];
  },
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
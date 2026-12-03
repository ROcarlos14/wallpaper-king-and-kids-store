import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  distDir: process.env.NEXT_TEST_BUILD === "1" ? ".next-verify" : ".next",
  serverExternalPackages: ["@electric-sql/pglite", "pg", "sharp"],
  outputFileTracingIncludes: {
    "/*": ["./src/lib/schema.sql"],
    "/api/**/*": ["./src/lib/schema.sql"],
    "/product-images/[filename]": ["./product images/**/*"],
    "/api/admin/product-images": ["./product images/**/*"],
  },
  experimental: {
    workerThreads: false,
    cpus: 1,
  },
  images: {
    formats: ["image/avif", "image/webp"],
    deviceSizes: [360, 420, 640, 750, 828, 1080, 1200],
    imageSizes: [64, 96, 128, 180, 256, 384],
    minimumCacheTTL: 60 * 60 * 24 * 30,
  },
  webpack: (config, { dev }) => {
    if (dev) {
      config.watchOptions = {
        ...config.watchOptions,
        ignored: [
          "**/node_modules/**",
          "**/.git/**",
          "**/.next/**",
          "**/.next-verify/**",
          "**/.store-data/**",
          "**/.image-cache/**",
        ],
      };
    }
    return config;
  },
};

export default nextConfig;

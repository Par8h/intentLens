import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Cache Components runs everything on Node.js (required for page fetching)
  // and rejects `export const runtime`; see docs/DECISIONS.md D-008.
  cacheComponents: true,
  partialPrefetching: true,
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

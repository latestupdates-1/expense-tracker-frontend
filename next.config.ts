import type { NextConfig } from "next";

/**
 * Backend origin used by the Next.js server for the `/api/*` proxy and by
 * Server Components (`src/lib/auth/server.ts`, `src/proxy.ts`).
 *
 * `NEXT_PUBLIC_API_URL` is baked into the image at build time (see Dockerfile
 * and `[build.args]` in fly.toml). Browser requests always use same-origin
 * `/api/v1/...` URLs so HttpOnly auth cookies stay first-party and no CORS or
 * Private Network Access checks are involved.
 */
const BACKEND_API_URL = (
  process.env.API_URL ??
  process.env.NEXT_PUBLIC_API_URL ??
  "http://localhost:3000"
).replace(/\/+$/, "");

const nextConfig: NextConfig = {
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
  async rewrites() {
    return [
      {
        source: "/api/:path*",
        destination: `${BACKEND_API_URL}/api/:path*`,
      },
    ];
  },
};

export default nextConfig;

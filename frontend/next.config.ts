import type { NextConfig } from "next";

// The browser talks to the API through this app (/api/...), so the session cookie is
// same-origin, HttpOnly and SameSite. API_PROXY_TARGET is where FastAPI listens.
const API = (process.env.API_PROXY_TARGET || "http://localhost:8002").replace(/\/$/, "");

const nextConfig: NextConfig = {
  reactStrictMode: true,
  // Lets a production build run beside `next dev` without sharing .next (e.g. NEXT_DIST_DIR=.next-build).
  distDir: process.env.NEXT_DIST_DIR || ".next",
  poweredByHeader: false,
  async rewrites() {
    return [
      { source: "/api/:path*", destination: `${API}/api/:path*` },
      { source: "/health", destination: `${API}/health` },
    ];
  },
  async redirects() {
    return [
      // The live map is the home page now; old /map links (and their ?fire= / ?near= query) still work.
      { source: "/map", destination: "/", permanent: false },
      { source: "/manager", destination: "/admin", permanent: false },
      { source: "/manager/:path*", destination: "/admin/:path*", permanent: false },
    ];
  },
  async headers() {
    return [
      {
        source: "/:path*",
        headers: [
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          { key: "X-Frame-Options", value: "DENY" },
          { key: "Permissions-Policy", value: "geolocation=(self), camera=(), microphone=()" },
        ],
      },
    ];
  },
};

export default nextConfig;

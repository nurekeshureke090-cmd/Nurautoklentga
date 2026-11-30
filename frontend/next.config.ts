import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  reactStrictMode: true,
  poweredByHeader: false,
  headers: async () => [
    {
      source: "/(.*)",
      headers: [
        { key: "X-Frame-Options", value: "DENY" },
        { key: "X-Content-Type-Options", value: "nosniff" },
        { key: "X-XSS-Protection", value: "1; mode=block" },
        { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
        { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=()" },
        {
          key: "Content-Security-Policy",
          value: [
            "default-src 'self'",
            "script-src 'self' 'unsafe-eval' 'unsafe-inline'",
            "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
            "img-src 'self' data: https://*.googleusercontent.com https://*.google.com",
            // Voiceover playback (Ovoz studiyasi). Production serves /api/storage/*
            // from the same origin, so 'self' covers it; the dev origins below keep
            // local development working when the app points at the remote API.
            "media-src 'self' data: https://pyksel.com.uz http://localhost:4502 http://162.35.181.170:4502",
            "font-src 'self' https://fonts.gstatic.com",
            "connect-src 'self' http://localhost:4502 http://162.35.181.170:4502",
            "navigate-src 'self' http://localhost:4502 http://162.35.181.170:4502 https://accounts.google.com",
            "frame-ancestors 'none'",
          ].join("; "),
        },
      ],
    },
  ],
  images: {
    remotePatterns: [
      { protocol: "https", hostname: "*.googleusercontent.com" },
      { protocol: "https", hostname: "*.google.com" },
    ],
  },
};

export default nextConfig;

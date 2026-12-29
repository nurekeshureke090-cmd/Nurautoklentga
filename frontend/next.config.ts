import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  reactStrictMode: true,
  poweredByHeader: false,
  serverExternalPackages: ["googleapis", "youtubei.js"],
  /**
   * Backend bundle (`_backend/bundle.cjs`) runtime'da `require()` bilan yuklanadi,
   * shuning uchun uni serverless funksiya chiqishiga qo'lda qo'shamiz.
   */
  outputFileTracingIncludes: {
    "/backend/[...path]": ["./_backend/**"],
  },
  async rewrites() {
    // Vercel: `/backend/*` ni Next Route Handler (`src/app/backend/[...path]`) ushlaydi —
    // u Express ilovasini (backend bundle) shu funksiya ichida ishga tushiradi.
    // Bitta domen, CORS yo'q. Lokal devda esa quyidagi rewrites ishlatiladi.
    if (process.env.VERCEL) return [];
    const backend = "http://localhost:4502";
    return [
      { source: "/api/:path*", destination: `${backend}/:path*` },
      { source: "/auth/:path*", destination: `${backend}/auth/:path*` },
      { source: "/youtube/:path*", destination: `${backend}/youtube/:path*` },
      { source: "/research/:path*", destination: `${backend}/research/:path*` },
      { source: "/ai/:path*", destination: `${backend}/ai/:path*` },
      { source: "/video-ideas/:path*", destination: `${backend}/video-ideas/:path*` },
      { source: "/script/:path*", destination: `${backend}/script/:path*` },
      { source: "/thumbnail/:path*", destination: `${backend}/thumbnail/:path*` },
      { source: "/support/:path*", destination: `${backend}/support/:path*` },
      { source: "/image/:path*", destination: `${backend}/image/:path*` },
      { source: "/audio/:path*", destination: `${backend}/audio/:path*` },
      { source: "/video/:path*", destination: `${backend}/video/:path*` },
      { source: "/model-settings/:path*", destination: `${backend}/model-settings/:path*` },
      { source: "/jobs/:path*", destination: `${backend}/jobs/:path*` },
      { source: "/storage/:path*", destination: `${backend}/storage/:path*` },
      { source: "/health", destination: `${backend}/health` },
      { source: "/api-docs/:path*", destination: `${backend}/api-docs/:path*` },
    ];
  },
  headers: async () => [
    {
      // Kengaytma ZIP'i har yangilanishda o'zgaradi: eski nusxa keshdan berilmasin.
      source: "/extension/:file*",
      headers: [{ key: "Cache-Control", value: "no-store, max-age=0" }],
    },
    {
      source: "/(.*)",
      headers: [
        { key: "X-Content-Type-Options", value: "nosniff" },
        { key: "X-Frame-Options", value: "DENY" },
        { key: "X-XSS-Protection", value: "1; mode=block" },
        { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
        {
          key: "Permissions-Policy",
          value: "camera=(), microphone=(), geolocation=(), interest-cohort=()",
        },
        {
          key: "Content-Security-Policy",
          value: [
            "default-src 'self'",
            // cdn.jsdelivr.net + huggingface: in-browser Whisper for word-level voice sync (lib/word-sync.ts)
            "script-src 'self' 'unsafe-eval' 'unsafe-inline' 'wasm-unsafe-eval' https://cdn.jsdelivr.net",
            "worker-src 'self' blob:",
            "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
            "img-src 'self' data: blob: https://*.googleusercontent.com https://*.google.com https://*.ytimg.com",
            "media-src 'self' data: blob: https://pyksel.com.uz http://localhost:4502 http://162.35.181.170:4502",
            "font-src 'self' https://fonts.gstatic.com",
            "connect-src 'self' blob: data: http://localhost:4502 http://162.35.181.170:4502 https://*.e2b.app https://www.googleapis.com https://youtube.googleapis.com https://text.pollinations.ai https://cdn.jsdelivr.net https://cdnjs.cloudflare.com https://raw.githubusercontent.com https://en.wikipedia.org https://en.wikinews.org https://www.wikidata.org https://commons.wikimedia.org https://upload.wikimedia.org https://huggingface.co https://*.huggingface.co https://*.hf.co",
            "navigate-src 'self' http://localhost:4502 http://162.35.181.170:4502 https://accounts.google.com https://flow.google.com https://*.e2b.app",
            "frame-ancestors 'none'",
          ].join("; "),
        },
      ],
    },
  ],
};

export default nextConfig;

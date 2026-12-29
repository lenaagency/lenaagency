import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Do NOT set `output: "export"` — Vercel needs the Next.js server build.
  async redirects() {
    return [
      { source: "/en", destination: "/", permanent: true },
      { source: "/en/:path*", destination: "/:path*", permanent: true },
      {
        source: "/covers/:file.png",
        destination: "/covers/:file.jpg",
        permanent: true,
      },
    ];
  },
  async headers() {
    return [
      {
        source: "/covers/:path*",
        headers: [
          {
            key: "Cache-Control",
            value: "public, max-age=31536000, immutable",
          },
        ],
      },
      {
        source: "/og.jpg",
        headers: [
          {
            key: "Cache-Control",
            value: "public, max-age=86400",
          },
        ],
      },
    ];
  },
  images: {
    // Local /covers/* via next/image; external cover URLs use <img> in CoverCard
    remotePatterns: [
      { protocol: "https", hostname: "drive.google.com" },
      { protocol: "https", hostname: "lh3.googleusercontent.com" },
      { protocol: "https", hostname: "drive.usercontent.google.com" },
      { protocol: "https", hostname: "i.imgur.com" },
      { protocol: "https", hostname: "contents.kyobobook.co.kr" },
    ],
  },
};

export default nextConfig;

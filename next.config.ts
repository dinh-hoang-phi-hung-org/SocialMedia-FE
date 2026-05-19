/** @type {import('next').NextConfig} */
import i18nConfig from "./next-i18next.config.js";

const nextConfig = {
  /* config options here */
  i18n: i18nConfig.i18n,
  images: {
    remotePatterns: [
      {
        protocol: "http",
        hostname: "localhost",
      },
      {
        protocol: "https",
        hostname: `${process.env.NEXT_PUBLIC_IMAGE_SOURCE}`,
      },
    ],
  },
  async headers() {
    return [
      {
        source: "/(.*)",
        headers: [
          {
            key: "Cross-Origin-Opener-Policy",
            value: "same-origin-allow-popups",
          },
          {
            key: "Cross-Origin-Embedder-Policy",
            value: "unsafe-none",
          },
        ],
      },
    ];
  },
};

export default nextConfig;

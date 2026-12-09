import type { NextConfig } from "next";
import { PHASE_PRODUCTION_BUILD } from "next/constants";
import createNextIntlPlugin from "next-intl/plugin";
import { assertBuildSiteUrl } from "./src/lib/site-url";

const withNextIntl = createNextIntlPlugin("./src/i18n/request.ts");

const nextConfig: NextConfig = {
  // The API runs on a separate origin (http://localhost:4000) and sets
  // session cookies. Next rewrites are not used for auth — the frontend talks
  // to the API directly via NEXT_PUBLIC_API_URL.
  images: {
    remotePatterns: [
      {
        protocol: "http",
        hostname: "localhost",
        port: "4000",
      },
      // D-10: the YouTube video header thumbnail. next/image's default loader keeps
      // the optimizer on, so Next fetches this host server-side and the learner's
      // browser only ever requests the image from this app's origin. Nothing else on
      // i.ytimg.com (or any other Google host) is allowed.
      {
        protocol: "https",
        hostname: "i.ytimg.com",
        pathname: "/vi/**",
      },
    ],
  },
};

export default function config(phase: string): NextConfig {
  // PUB-02 / WR-01: a production build must never publish canonical, hreflang,
  // sitemap or share URLs from a silently assumed origin. Throws when unset.
  if (phase === PHASE_PRODUCTION_BUILD) {
    const { warning } = assertBuildSiteUrl(process.env);
    if (warning) console.warn(warning);
  }
  return withNextIntl(nextConfig);
}

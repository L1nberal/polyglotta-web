import type { MetadataRoute } from "next";
import { absoluteUrl } from "@/lib/seo";

/**
 * Keeps crawlers on the public pages. This is not access control: the signed-in
 * routes are server-gated and carry noindex as well.
 */
export default function robots(): MetadataRoute.Robots {
  return {
    rules: {
      userAgent: "*",
      allow: "/",
      disallow: [
        "/*/analyze",
        "/*/collections",
        "/*/saved",
        "/*/home",
        "/*/onboarding",
        "/api/",
      ],
    },
    sitemap: absoluteUrl("/sitemap.xml"),
  };
}

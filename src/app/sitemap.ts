import type { MetadataRoute } from "next";
import { LEGAL_REVIEWED, LEGAL_UPDATED } from "@/features/legal/legal-status";
import { routing } from "@/i18n/routing";
import { LANDING_UPDATED, absoluteUrl, type PublicPath } from "@/lib/seo";

/**
 * Public pages only, in every locale, each with hreflang alternates (x-default
 * -> /en). "/" is never listed (it redirects), nor are sign-in, signup or any
 * signed-in route. Legal pages join once they have been reviewed.
 */
export default function sitemap(): MetadataRoute.Sitemap {
  const paths: PublicPath[] = ["", ...(LEGAL_REVIEWED ? (["/privacy", "/terms"] as const) : [])];

  return paths.flatMap((path) =>
    routing.locales.map((locale) => {
      const languages: Record<string, string> = {};
      for (const l of routing.locales) languages[l] = absoluteUrl(`/${l}${path}`);
      languages["x-default"] = absoluteUrl(`/${routing.defaultLocale}${path}`);

      return {
        url: absoluteUrl(`/${locale}${path}`),
        lastModified: path === "" ? LANDING_UPDATED : LEGAL_UPDATED,
        alternates: { languages },
      };
    }),
  );
}

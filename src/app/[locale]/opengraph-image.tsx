import { notFound } from "next/navigation";
import { hasLocale } from "next-intl";
import { renderOgImage, OG_SIZE } from "@/features/og/render-og";
import { routing } from "@/i18n/routing";

/**
 * Per-locale social share image (D-14): /vi, /en and /zh opengraph-image,
 * prerendered at build. The page metadata (lib/seo.ts) points og:image and
 * twitter:image here.
 */

export const size = OG_SIZE;
export const contentType = "image/png";

export function generateStaticParams() {
  return routing.locales.map((locale) => ({ locale }));
}

export default async function Image({
  params,
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  if (!hasLocale(routing.locales, locale)) notFound();
  return renderOgImage(locale);
}

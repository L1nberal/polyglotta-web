import localFont from "next/font/local";

/**
 * Display face for headings (D-23): Baloo 2 at weight 600, a static instance
 * subset to Latin and Vietnamese (see src/assets/fonts/SUBSETTING.md). This is
 * the only file allowed to import next/font. next/font/local self-hosts the file
 * under /_next/static/media, so no browser request reaches a font host, and the
 * default adjusted fallback keeps the swap from shifting layout. Chinese
 * headings fall through to the system stack per glyph (`--font-heading` ends in
 * `--font-system`).
 */
export const displayFont = localFont({
  src: "../../assets/fonts/Baloo2-600-sub.ttf",
  weight: "600",
  display: "swap",
  variable: "--font-display",
});

import Link from "next/link";
import { LogoMark } from "@/features/illustration/LogoMark";
import type { Locale } from "@/i18n/routing";
import { HeaderAuthLinks } from "./HeaderAuthLinks";
import { LanguageSwitcher } from "./LanguageSwitcher";

/**
 * Shared public header (D-12): one 56px row, brand left, then the language
 * Select, then Log in and Create account on every public page except the
 * landing page, whose hero carries both (quick 261207-gju; they render through
 * the HeaderAuthLinks client island), in the same 1152px container as the
 * hero. The brand is the 28px P-bubble mark plus the Baloo 2 wordmark (D-36);
 * the mark is decorative, so the link's accessible name is the text. The root
 * is a z-30 layer, above every in-page decoration (hero blobs) and below the
 * Radix layers and the skip link at z-50. Below 360px the wordmark is visually
 * hidden (it stays the brand link's accessible name) so the row fits at 320px.
 * It scrolls with the page (UI-SPEC A8) and never holds a filled button
 * (accent rule): Create account is an outline link here and the filled one
 * lives in the hero.
 */
export function PublicHeader({
  locale,
  brand,
  loginLabel,
  signupLabel,
  languageLabel,
  languages,
}: {
  locale: Locale;
  brand: string;
  loginLabel: string;
  signupLabel: string;
  languageLabel: string;
  languages: { locale: Locale; name: string }[];
}) {
  return (
    <header className="relative z-30 h-14 bg-background">
      <div className="mx-auto flex h-full max-w-6xl items-center gap-2 px-4 sm:gap-4 sm:px-6">
        <Link
          href={`/${locale}`}
          className="mr-auto inline-flex items-center gap-2 font-heading text-base font-semibold tracking-normal"
        >
          <LogoMark size={28} />
          <span className="max-[359px]:sr-only">{brand}</span>
        </Link>
        <LanguageSwitcher label={languageLabel} current={locale} options={languages} />
        <HeaderAuthLinks locale={locale} loginLabel={loginLabel} signupLabel={signupLabel} />
      </div>
    </header>
  );
}

import Link from "next/link";
import type { Locale } from "@/i18n/routing";
import { WaveDivider } from "@/features/illustration/WaveDivider";
import { FooterLanguageLinks } from "./FooterLanguageLinks";

const LINK_CLASS =
  "rounded-sm py-2 text-sm text-foreground underline-offset-4 outline-none hover:underline focus-visible:ring-3 focus-visible:ring-ring/80";

/**
 * Shared public footer (D-12, D-21): legal and account links, crawlable
 * language links, and the copyright on the teal band under a wave divider.
 * All copy arrives pre-translated.
 */
export function PublicFooter({
  locale,
  labels,
  languages,
}: {
  locale: Locale;
  labels: {
    footerLabel: string;
    privacy: string;
    terms: string;
    login: string;
    signup: string;
    languagesLabel: string;
    copyright: string;
  };
  languages: { locale: Locale; name: string }[];
}) {
  return (
    <footer>
      <WaveDivider band="band-teal" />
      <div className="bg-band-teal px-4 py-12 sm:px-6">
        <div className="mx-auto flex max-w-6xl flex-col gap-8 sm:flex-row sm:justify-between">
          <nav aria-label={labels.footerLabel} className="flex flex-wrap gap-x-4 sm:flex-col">
            <Link href={`/${locale}/privacy`} className={LINK_CLASS}>
              {labels.privacy}
            </Link>
            <Link href={`/${locale}/terms`} className={LINK_CLASS}>
              {labels.terms}
            </Link>
            <Link href={`/${locale}/sign-in`} className={LINK_CLASS}>
              {labels.login}
            </Link>
            <Link href={`/${locale}/signup`} className={LINK_CLASS}>
              {labels.signup}
            </Link>
          </nav>
          <div role="group" aria-labelledby="footer-languages" className="flex flex-col">
            <p id="footer-languages" className="text-sm font-semibold text-foreground">
              {labels.languagesLabel}
            </p>
            <div className="flex flex-wrap gap-x-4 sm:flex-col">
              <FooterLanguageLinks current={locale} options={languages} />
            </div>
          </div>
          <p className="text-sm text-muted-foreground">{labels.copyright}</p>
        </div>
      </div>
    </footer>
  );
}

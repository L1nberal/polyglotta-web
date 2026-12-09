"use client";

import { usePathname } from "@/i18n/navigation";
import type { Locale } from "@/i18n/routing";

const TINT: Record<Locale, string> = {
  vi: "bg-sun",
  en: "bg-teal",
  zh: "bg-violet",
};

/** 8px language tint dot (D-21); decorative, the autonym is the label. */
function Dot({ locale }: { locale: Locale }) {
  return (
    <span
      aria-hidden="true"
      className={`size-2 shrink-0 rounded-full motion-safe:group-hover:animate-wobble motion-safe:group-focus-visible:animate-wobble ${TINT[locale]}`}
    />
  );
}

/**
 * Same-page links to every locale for the footer (D-12). Plain anchors with
 * hreflang keep them crawlable in the prerendered HTML; the current locale is
 * text, not a link.
 */
export function FooterLanguageLinks({
  current,
  options,
}: {
  current: Locale;
  options: { locale: Locale; name: string }[];
}) {
  const path = usePathname();

  return (
    <>
      {options.map((option) =>
        option.locale === current ? (
          <span
            key={option.locale}
            lang={option.locale}
            aria-current="page"
            className="inline-flex items-center gap-2 py-2 text-sm text-muted-foreground"
          >
            <Dot locale={option.locale} />
            {option.name}
          </span>
        ) : (
          <a
            key={option.locale}
            href={`/${option.locale}${path === "/" ? "" : path}`}
            hrefLang={option.locale}
            lang={option.locale}
            className="group inline-flex items-center gap-2 rounded-sm py-2 text-sm text-foreground underline-offset-4 outline-none hover:underline focus-visible:ring-3 focus-visible:ring-ring/80"
          >
            <Dot locale={option.locale} />
            {option.name}
          </a>
        ),
      )}
    </>
  );
}

import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { hasLocale } from "next-intl";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { LegalPage } from "@/features/legal/LegalPage";
import { TERMS_SECTIONS, buildLegalSections } from "@/features/legal/legal-content";
import { LEGAL_REVIEWED, LEGAL_UPDATED } from "@/features/legal/legal-status";
import { JsonLd } from "@/features/public/JsonLd";
import { routing } from "@/i18n/routing";
import { publicPageMetadata, webPageJsonLd } from "@/lib/seo";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string }>;
}): Promise<Metadata> {
  const { locale } = await params;
  if (!hasLocale(routing.locales, locale)) return {};

  const t = await getTranslations({ locale, namespace: "legal" });
  const meta = await getTranslations({ locale, namespace: "meta" });
  return publicPageMetadata({
    locale,
    path: "/terms",
    // Plain title: the root template appends " | Polyglot".
    title: t("terms.title"),
    description: t("terms.description"),
    ogAlt: meta("og.alt"),
    // Unreviewed legal copy stays out of search results (UI-SPEC Q2).
    noindex: !LEGAL_REVIEWED,
  });
}

export default async function TermsPage({
  params,
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  if (!hasLocale(routing.locales, locale)) notFound();
  setRequestLocale(locale);

  const t = await getTranslations({ locale, namespace: "legal" });
  const page = await getTranslations({ locale, namespace: "legal.terms" });
  const date = new Intl.DateTimeFormat(locale, { dateStyle: "long", timeZone: "UTC" }).format(
    new Date(LEGAL_UPDATED),
  );

  return (
    <>
      <JsonLd
        data={webPageJsonLd({
          locale,
          path: "/terms",
          name: t("terms.title"),
          description: t("terms.description"),
        })}
      />
      <LegalPage
        locale={locale}
        title={t("terms.title")}
        updated={t("updated", { date })}
        notice={LEGAL_REVIEWED ? undefined : t("reviewNotice")}
        sections={buildLegalSections(page, TERMS_SECTIONS, t("contact"))}
      />
    </>
  );
}

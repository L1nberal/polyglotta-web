import type { ReactNode } from "react";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { hasLocale } from "next-intl";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { routing } from "@/i18n/routing";
import { SITE_NAME, siteUrl } from "@/lib/seo";
import { GoogleAnalytics } from "@/features/public/GoogleAnalytics";
import { displayFont } from "./fonts";
import "../globals.css";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string }>;
}): Promise<Metadata> {
  const { locale } = await params;
  // metadataBase lives here, not in a page: file-convention image URLs resolve
  // against the layout's base (RESEARCH Pitfall 4).
  const metadataBase = new URL(siteUrl());
  if (!hasLocale(routing.locales, locale)) return { metadataBase };

  const t = await getTranslations({ locale, namespace: "meta" });
  return {
    metadataBase,
    title: { default: t("landing.title"), template: `%s | ${SITE_NAME}` },
    description: t("landing.description"),
  };
}

export function generateStaticParams() {
  return routing.locales.map((locale) => ({ locale }));
}

export default async function LocaleLayout({
  children,
  params,
}: {
  children: ReactNode;
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;

  if (!hasLocale(routing.locales, locale)) {
    notFound();
  }

  setRequestLocale(locale);

  // No NextIntlClientProvider here (PERF-L1): each route group mounts its own with only the
  // namespaces its client components read, see i18n/client-messages.ts.
  return (
    <html lang={locale} className={displayFont.variable} suppressHydrationWarning>
      <body className="min-h-screen bg-background text-foreground antialiased">
        {children}
        <GoogleAnalytics />
      </body>
    </html>
  );
}

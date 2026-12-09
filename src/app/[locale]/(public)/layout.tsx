import type { ReactNode } from "react";
import { notFound } from "next/navigation";
import { hasLocale, NextIntlClientProvider } from "next-intl";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { PublicFooter } from "@/features/public/PublicFooter";
import { PublicHeader } from "@/features/public/PublicHeader";
import { SkipLink } from "@/features/public/SkipLink";
import { clientMessagesFor, loadMessages } from "@/i18n/client-messages";
import { routing } from "@/i18n/routing";

/**
 * Public route group: the landing page and the legal pages. It owns the shared
 * shell, in order: skip link, header, main landmark, footer (D-12). Its provider sends the
 * browser only the namespaces its client components read, none today (PERF-L1).
 */
export default async function PublicLayout({
  children,
  params,
}: {
  children: ReactNode;
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  if (!hasLocale(routing.locales, locale)) notFound();
  // A child segment is not covered by the root layout's call.
  setRequestLocale(locale);
  const messages = await loadMessages(locale);
  const nav = await getTranslations("publicNav");
  const landing = await getTranslations("landing");
  const autonyms = await getTranslations("onboarding.languages");
  const languages = routing.locales.map((code) => ({ locale: code, name: autonyms(code) }));

  return (
    <NextIntlClientProvider locale={locale} messages={clientMessagesFor(messages, "public")}>
      <div className="flex min-h-screen flex-col">
        <SkipLink label={nav("skip")} />
        <PublicHeader
          locale={locale}
          brand={landing("title")}
          loginLabel={landing("login")}
          signupLabel={landing("cta")}
          languageLabel={nav("language")}
          languages={languages}
        />
        <main id="main" tabIndex={-1} className="flex-1 outline-none">
          {children}
        </main>
        <PublicFooter
          locale={locale}
          labels={{
            footerLabel: nav("footerLabel"),
            privacy: nav("privacy"),
            terms: nav("terms"),
            login: landing("login"),
            signup: landing("cta"),
            languagesLabel: nav("languagesLabel"),
            copyright: nav("copyright", { year: new Date().getFullYear() }),
          }}
          languages={languages}
        />
      </div>
    </NextIntlClientProvider>
  );
}

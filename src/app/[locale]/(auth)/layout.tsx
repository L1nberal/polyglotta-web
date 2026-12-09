import type { ReactNode } from "react";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { hasLocale, NextIntlClientProvider } from "next-intl";
import { setRequestLocale } from "next-intl/server";
import { AuthMotionLoader } from "@/features/motion/AuthMotionLoader";
import { clientMessagesFor, loadMessages } from "@/i18n/client-messages";
import { routing } from "@/i18n/routing";

// Sign-in, signup and onboarding carry no unique content: keep them out of the
// index but let crawlers follow their links.
export const metadata: Metadata = {
  robots: { index: false, follow: true },
};

export default async function AuthLayout({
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

  return (
    <NextIntlClientProvider locale={locale} messages={clientMessagesFor(messages, "auth")}>
      {children}
      {/* Lazy motion (D-25): loaded after hydration, renders nothing, never blocks a page. */}
      <AuthMotionLoader />
    </NextIntlClientProvider>
  );
}

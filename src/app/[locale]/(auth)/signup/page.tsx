import type { Metadata } from "next";
import { hasLocale } from "next-intl";
import { getTranslations } from "next-intl/server";
import { AuthCard } from "@/features/auth/AuthCard";
import { AuthShell } from "@/features/auth/AuthShell";
import { routing } from "@/i18n/routing";

/**
 * Tab title only (IN-04, WCAG 2.4.2): the locale layout's template adds the
 * site name. Robots stay with the auth route group layout's noindex.
 */
export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string }>;
}): Promise<Metadata> {
  const { locale } = await params;
  if (!hasLocale(routing.locales, locale)) return {};

  const t = await getTranslations({ locale, namespace: "auth" });
  return { title: t("tabs.signup") };
}

export default async function SignUpPage({
  params,
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;

  return (
    <AuthShell>
      <AuthCard locale={locale} defaultMode="signup" />
    </AuthShell>
  );
}

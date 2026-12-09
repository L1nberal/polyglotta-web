import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { hasLocale } from "next-intl";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { Blob } from "@/features/illustration/Blob";
import { LanguageWizard } from "@/features/onboarding/LanguageWizard";
import { AppHeader } from "@/features/shell/AppHeader";
import { routing } from "@/i18n/routing";
import { getServerSession } from "@/lib/server-session";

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

  const t = await getTranslations({ locale, namespace: "onboarding" });
  return { title: t("nativeTitle") };
}

export default async function OnboardingPage({
  params,
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  setRequestLocale(locale);
  const session = await getServerSession();

  if (session.status !== "ok") {
    redirect(`/${locale}/signup`);
  }

  if (session.profile.onboardingCompleted && session.profile.nativeLanguage) {
    redirect(`/${session.profile.nativeLanguage}/home`);
  }

  const t = await getTranslations("nav");

  // AUTH-05: onboarding is an authenticated page, so it carries the same
  // header (and Log out) as the app shell. The wizard stays the focal point.
  return (
    <div className="min-h-screen">
      <AppHeader locale={locale} brand={t("brand")} logoutLabel={t("logout")} />
      <main className="relative flex min-h-[calc(100vh-3.25rem)] flex-col justify-center overflow-x-clip">
        <div data-motion="wizard-blob" aria-hidden="true" className="pointer-events-none absolute -right-24 -top-16">
          <Blob tint="sun" size={288} />
        </div>
        <div data-motion="wizard-blob" aria-hidden="true" className="pointer-events-none absolute -bottom-24 -left-20">
          <Blob tint="violet" size={320} />
        </div>
        <div className="relative mx-auto w-full max-w-2xl px-6">
          <LanguageWizard />
        </div>
      </main>
    </div>
  );
}

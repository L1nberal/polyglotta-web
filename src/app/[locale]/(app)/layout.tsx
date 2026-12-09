import type { ReactNode } from "react";
import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { NextIntlClientProvider } from "next-intl";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { AppHeader } from "@/features/shell/AppHeader";
import { AppMotionLoader } from "@/features/motion/AppMotionLoader";
import { AppNav } from "@/features/shell/AppNav";
import { TourProvider } from "@/features/tour/TourProvider";
import { clientMessagesFor, loadMessages } from "@/i18n/client-messages";
import { getServerSession } from "@/lib/server-session";

// Signed-in pages are server-gated; noindex is defence in depth (RESEARCH A11).
export const metadata: Metadata = {
  robots: { index: false, follow: false },
};

/**
 * Server-side gate for every learning page (AUTH-03, ONBD-01).
 * Unauthenticated/unverified users go to signup; verified users who have not
 * finished language onboarding go to the wizard. Nothing here trusts client
 * state — the decision comes from the API's answer for the incoming cookie.
 */
export default async function AppLayout({
  children,
  params,
}: {
  children: ReactNode;
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  setRequestLocale(locale);
  const t = await getTranslations("nav");
  const session = await getServerSession();

  if (session.status !== "ok") {
    redirect(`/${locale}/signup`);
  }

  const { profile } = session;

  if (!profile.onboardingCompleted || !profile.nativeLanguage) {
    redirect(`/${locale}/onboarding`);
  }

  // The UI language follows the native language (D-06): stay in that subtree.
  if (profile.nativeLanguage !== locale) {
    redirect(`/${profile.nativeLanguage}/analyze`);
  }

  // Past the gates the locale is the user's native language, so it is a valid catalog.
  const messages = await loadMessages(locale);

  // AUTH-05: the shared header carries the logout control. TourProvider encloses
  // header, nav and page so the Help menu and the Analyze page share one replay state (D-19).
  return (
    <NextIntlClientProvider locale={locale} messages={clientMessagesFor(messages, "app")}>
      <TourProvider>
        {/* The last row fills the screen height, so a page can pin content to the bottom edge. */}
        <div className="grid min-h-dvh grid-rows-[auto_auto_1fr]">
          <AppHeader
            locale={locale}
            brand={t("brand")}
            logoutLabel={t("logout")}
            helpLabel={t("help")}
            showTourLabel={t("showTour")}
          />
          <AppNav
            locale={locale}
            labels={{ main: t("mainLabel"), analyze: t("analyze"), collections: t("collections") }}
          />
          <div className="min-w-0">{children}</div>
        </div>
        {/* Lazy motion (D-25): loaded after hydration, renders nothing, never blocks a page. */}
        <AppMotionLoader />
      </TourProvider>
    </NextIntlClientProvider>
  );
}

import type { Metadata } from "next";
import { hasLocale } from "next-intl";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { AnalysisWorkspace } from "@/features/analysis/AnalysisWorkspace";
import { CollectionChoiceProvider } from "@/features/analysis/CollectionChoiceContext";
import type { SupportedLanguage } from "@/features/analysis/types";
import { fetchCollections } from "@/features/collections/collections-server";
import { TourLoader } from "@/features/tour/TourLoader";
import { routing } from "@/i18n/routing";
import { getServerSession } from "@/lib/server-session";

/**
 * Tab title only (IN-04, WCAG 2.4.2): the locale layout's template adds the
 * site name. Robots stay with the (app) layout's noindex.
 */
export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string }>;
}): Promise<Metadata> {
  const { locale } = await params;
  if (!hasLocale(routing.locales, locale)) return {};

  const t = await getTranslations({ locale, namespace: "nav" });
  return { title: t("analyze") };
}

/**
 * Analysis screen. The target language comes from the server session profile
 * and is handed to the client; the browser never chooses it (T-02-16). The
 * learner's collections are fetched here too (which also guarantees the default
 * exists) so the Save to select renders with the first paint (COLL-02).
 * The first-entry tour starts only when GET /api/me says it was never seen
 * (tourCompletedAt === null, D-18); the decision is never made on the client.
 * Authenticated screen: no indexable metadata.
 */
export default async function AnalyzePage({
  params,
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  setRequestLocale(locale);

  const session = await getServerSession();

  if (session.status !== "ok" || !session.profile.targetLanguage) {
    return null; // The (app) layout gate has already redirected.
  }

  const targetLanguage = session.profile.targetLanguage as SupportedLanguage;
  const [names, collections] = await Promise.all([
    getTranslations("languageNames"),
    fetchCollections(),
  ]);

  return (
    <CollectionChoiceProvider
      collections={collections.status === "ok" ? collections.collections : null}
    >
      <AnalysisWorkspace targetLanguage={targetLanguage} targetName={names(targetLanguage)} />
      <TourLoader autoStart={session.profile.tourCompletedAt === null} />
    </CollectionChoiceProvider>
  );
}

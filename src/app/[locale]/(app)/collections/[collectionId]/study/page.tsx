import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ChevronLeft } from "lucide-react";
import { hasLocale } from "next-intl";
import { getTranslations, setRequestLocale } from "next-intl/server";
import type { SupportedLanguage } from "@/features/analysis/types";
import { fetchCollections } from "@/features/collections/collections-server";
import { collectionDisplayName } from "@/features/collections/displayName";
import { StudySession } from "@/features/study/StudySession";
import { routing } from "@/i18n/routing";
import { getServerSession } from "@/lib/server-session";

/**
 * Generic tab title on purpose (IN-04, T-06-93): never the collection name,
 * never reads collectionId or calls a loader. The locale layout's template adds
 * the site name; robots stay with the (app) layout's noindex.
 */
export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string }>;
}): Promise<Metadata> {
  const { locale } = await params;
  if (!hasLocale(routing.locales, locale)) return {};

  const t = await getTranslations({ locale, namespace: "study" });
  return { title: t("button") };
}

/**
 * Study route of one collection (STUDY-01). The id in the URL is untrusted:
 * it must be one of the signed-in learner's own collections, otherwise the
 * parent not-found page renders. Authenticated screen: no indexable metadata.
 * Levels come from the server session: the reveal shows none while the server's
 * word-level switch is off (G-05-12).
 */
export default async function StudyPage({
  params,
}: {
  params: Promise<{ locale: string; collectionId: string }>;
}) {
  const { locale, collectionId } = await params;
  setRequestLocale(locale);

  const session = await getServerSession();

  if (session.status !== "ok" || !session.profile.targetLanguage || !session.profile.nativeLanguage) {
    return null; // The (app) layout gate has already redirected.
  }

  const [t, result] = await Promise.all([getTranslations("collections"), fetchCollections()]);

  // A failed read is not a missing collection: show a load error with a way
  // back instead of the not-found page, before any id lookup.
  if (result.status === "error") {
    return (
      <main className="mx-auto max-w-xl px-6 py-8 pb-16">
        <Link
          href={`/${locale}/collections`}
          className="inline-flex items-center gap-1 text-sm font-semibold max-md:min-h-11"
        >
          <ChevronLeft aria-hidden="true" className="size-4" />
          {t("back")}
        </Link>
        <p role="alert" className="mt-8 rounded-lg border p-4 text-sm text-foreground">
          {t("loadError")}
        </p>
      </main>
    );
  }

  const collection = result.collections.find((candidate) => candidate.id === collectionId);

  if (!collection) {
    notFound();
  }

  return (
    <main className="mx-auto max-w-xl px-6 py-8 pb-16">
      <StudySession
        collectionId={collection.id}
        displayName={collectionDisplayName(collection.name, t("defaultName"))}
        locale={locale}
        targetLanguage={session.profile.targetLanguage as SupportedLanguage}
        nativeLanguage={session.profile.nativeLanguage as SupportedLanguage}
        wordLevels={session.profile.wordLevels === true}
      />
    </main>
  );
}

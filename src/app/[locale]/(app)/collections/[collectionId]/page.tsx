import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ChevronLeft } from "lucide-react";
import { hasLocale } from "next-intl";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { levelDisplay } from "@/features/analysis/levels";
import { POS_ORDER } from "@/features/analysis/types";
import type { Pos, SupportedLanguage } from "@/features/analysis/types";
import { AddCardButton } from "@/features/collections/AddCardButton";
import { CardActions } from "@/features/collections/CardActions";
import { CollectionActions } from "@/features/collections/CollectionActions";
import { CardItem } from "@/features/collections/CardItem";
import { CardList } from "@/features/collections/CardList";
import { fetchCollectionCards } from "@/features/collections/collections-server";
import { collectionDisplayName } from "@/features/collections/displayName";
import { Mascot } from "@/features/illustration/Mascot";
import { StatusLine, StatusProvider } from "@/features/collections/StatusContext";
import { DueCount, DueCountsProvider } from "@/features/study/DueCounts";
import { ExportMenu } from "@/features/collections/transfer/ExportMenu";
import { StudyButton } from "@/features/study/StudyButton";
import { StudySettingsButton } from "@/features/study/StudySettingsButton";
import { routing } from "@/i18n/routing";
import { getServerSession } from "@/lib/server-session";

/**
 * Generic tab title on purpose (IN-04, T-06-93): a title reaches history,
 * bookmarks and screen shares, so it never carries the collection name, and it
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

  const t = await getTranslations({ locale, namespace: "nav" });
  return { title: t("collections") };
}

/**
 * Collection detail (COLL-03, D-04): the collection's cards newest first. The
 * id in the URL is untrusted; the API answers 404 for an unknown, foreign or
 * malformed id and the segment not-found page renders (T-03-14). Authenticated
 * screen: no indexable metadata. Levels come from the server session, never the
 * client: with the server's word-level switch off no card level shows (G-05-12).
 */
export default async function CollectionDetailPage({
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

  const targetLanguage = session.profile.targetLanguage as SupportedLanguage;
  const nativeLanguage = session.profile.nativeLanguage as SupportedLanguage;
  const wordLevels = session.profile.wordLevels === true;
  const [t, analysisT, studyT, result] = await Promise.all([
    getTranslations("collections"),
    getTranslations("analysis"),
    getTranslations("study"),
    fetchCollectionCards(collectionId),
  ]);

  if (result.status === "notFound") {
    notFound();
  }

  const backLink = (
    <Link
      href={`/${locale}/collections`}
      className="inline-flex items-center gap-1 text-sm font-semibold max-md:min-h-11"
    >
      <ChevronLeft aria-hidden="true" className="size-4" />
      {t("back")}
    </Link>
  );

  // A failed read is not an empty collection: say so, with no list and no heading.
  if (result.status === "error") {
    return (
      <main className="mx-auto max-w-3xl px-6 py-8 pb-16">
        {backLink}
        <p role="alert" className="mt-8 rounded-lg border p-4 text-sm text-foreground">
          {t("loadError")}
        </p>
      </main>
    );
  }

  const { collection, cards } = result;
  const displayName = collectionDisplayName(collection.name, t("defaultName"));
  const posNames = Object.fromEntries(
    POS_ORDER.map((pos) => [pos, analysisT(`posName.${pos}`)]),
  ) as Record<Pos, string>;

  return (
    <StatusProvider>
      <main className="mx-auto max-w-3xl px-6 py-8 pb-16">
        {backLink}
        <DueCountsProvider>
          <header className="mt-8 flex flex-col gap-2">
            <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
              <h1
                id="page-title"
                tabIndex={-1}
                className="min-w-0 break-words font-heading text-2xl font-semibold tracking-normal outline-none"
              >
                {displayName}
              </h1>
              {collection.isDefault ? <Badge variant="secondary">{t("defaultBadge")}</Badge> : null}
            </div>
            <p className="text-sm text-muted-foreground">{t("cardCount", { count: cards.length })}</p>
            <DueCount collectionId={collection.id} />
            <div className="mt-2 flex flex-wrap items-center gap-2">
              <AddCardButton
                collectionId={collection.id}
                locale={locale}
                targetLanguage={targetLanguage}
                nativeLanguage={nativeLanguage}
                wordLevels={wordLevels}
              />
              <StudyButton
                href={`/${locale}/collections/${collection.id}/study`}
                label={studyT("button")}
                accessibleName={studyT("buttonLabel", { name: displayName })}
                className="max-sm:w-full"
              />
              <StudySettingsButton collectionId={collection.id} displayName={displayName} />
              <ExportMenu
                collectionId={collection.id}
                displayName={displayName}
                cardCount={cards.length}
              />
              <CollectionActions
                collection={{ ...collection, cardCount: cards.length }}
                displayName={displayName}
                locale={locale}
                afterDelete="leave"
                className="justify-start"
              />
            </div>
          </header>
          <div className="mt-2">
            <StatusLine />
          </div>
          <div className="mt-4">
            {cards.length === 0 ? (
              <div className="flex flex-col items-center gap-2 py-12 text-center">
                <div aria-hidden="true" data-motion="empty-art">
                  <Mascot mood="think" size={96} />
                </div>
                <h2 className="font-heading text-base font-semibold">{t("cards.emptyTitle")}</h2>
                <p className="text-sm text-muted-foreground">{t("cards.emptyBody")}</p>
                <Button asChild variant="outline" size="lg" className="mt-4 max-md:h-11">
                  <Link href={`/${locale}/analyze`}>{t("emptyCta")}</Link>
                </Button>
              </div>
            ) : (
              <CardList
                cards={cards}
                label={t("cards.listLabel", { collection: displayName })}
                renderActions={(card) => (
                  <CardActions
                    card={card}
                    collectionId={collection.id}
                    collectionDisplayName={displayName}
                    locale={locale}
                    targetLanguage={targetLanguage}
                    nativeLanguage={nativeLanguage}
                    wordLevels={wordLevels}
                  />
                )}
                renderCard={(card, actions) => (
                  <CardItem
                    card={card}
                    targetLanguage={targetLanguage}
                    nativeLanguage={nativeLanguage}
                    posNames={posNames}
                    cefrLabel={(level) => analysisT("cefrLabel", { level: levelDisplay(level) })}
                    showLevel={wordLevels}
                    actions={actions}
                  />
                )}
              />
            )}
          </div>
        </DueCountsProvider>
      </main>
    </StatusProvider>
  );
}

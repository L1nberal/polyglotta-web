import type { Metadata } from "next";
import Link from "next/link";
import { hasLocale } from "next-intl";
import { getFormatter, getTranslations, setRequestLocale } from "next-intl/server";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { fetchCollections } from "@/features/collections/collections-server";
import type { SupportedLanguage } from "@/features/analysis/types";
import { CollectionActions } from "@/features/collections/CollectionActions";
import { CollectionGrid } from "@/features/collections/CollectionGrid";
import { NewCollectionButton } from "@/features/collections/NewCollectionButton";
import { ImportButton } from "@/features/collections/transfer/ImportButton";
import { CardFan } from "@/features/illustration/CardFan";
import { CollectionTile } from "@/features/collections/CollectionTile";
import {
  FocusTitleOnArrival,
  StatusLine,
  StatusProvider,
} from "@/features/collections/StatusContext";
import { collectionDisplayName } from "@/features/collections/displayName";
import { DueCount, DueCountsProvider } from "@/features/study/DueCounts";
import { StudyButton } from "@/features/study/StudyButton";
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
  return { title: t("collections") };
}

/**
 * Collections grid (D-04). Collections come from the API for the session
 * cookie; nothing in the URL selects them. Authenticated screen: no indexable
 * metadata. A failed read is shown as an error, never as an empty grid.
 */
export default async function CollectionsPage({
  params,
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  setRequestLocale(locale);

  const session = await getServerSession();

  if (session.status !== "ok") {
    return null; // The (app) layout gate has already redirected.
  }

  const [t, studyT, format, result] = await Promise.all([
    getTranslations("collections"),
    getTranslations("study"),
    getFormatter(),
    fetchCollections(),
  ]);

  const title = (
    <h1
      id="page-title"
      tabIndex={-1}
      className="font-heading text-2xl font-semibold tracking-normal outline-none"
    >
      {t("title")}
    </h1>
  );

  if (result.status === "error") {
    return (
      <main className="mx-auto max-w-5xl px-6 py-8">
        <div className="flex flex-wrap items-center justify-between gap-4">{title}</div>
        <p role="alert" className="mt-8 rounded-lg border p-4 text-sm text-foreground">
          {t("loadError")}
        </p>
      </main>
    );
  }

  const { collections } = result;
  const allEmpty = collections.every((collection) => collection.cardCount === 0);

  return (
    <main className="mx-auto max-w-5xl px-6 py-8">
      <StatusProvider>
        <DueCountsProvider>
          <FocusTitleOnArrival />
          <div className="flex flex-wrap items-center justify-between gap-4">
            {title}
            <div className="flex flex-wrap items-center gap-2 max-sm:w-full max-sm:flex-col-reverse">
              <ImportButton
                collections={collections.map((collection) => ({
                  id: collection.id,
                  displayName: collectionDisplayName(collection.name, t("defaultName")),
                  isDefault: collection.isDefault,
                }))}
                targetLanguage={session.profile.targetLanguage as SupportedLanguage}
              />
              <NewCollectionButton />
            </div>
          </div>
          <StatusLine />
          <div className="mt-6">
            <CollectionGrid
              collections={collections}
              renderTile={(collection, index) => {
                const displayName = collectionDisplayName(collection.name, t("defaultName"));

                return (
                  <CollectionTile
                    collection={collection}
                    index={index}
                    displayName={displayName}
                    cardCountLabel={t("cardCount", { count: collection.cardCount })}
                    updatedLabel={t("updated", {
                      date: format.dateTime(new Date(collection.updatedAt), { dateStyle: "medium" }),
                    })}
                    defaultBadgeLabel={t("defaultBadge")}
                    href={`/${locale}/collections/${collection.id}`}
                    studyAction={
                      <StudyButton
                        href={`/${locale}/collections/${collection.id}/study`}
                        label={studyT("button")}
                        accessibleName={studyT("buttonLabel", { name: displayName })}
                        className="relative z-10 px-3"
                      />
                    }
                    dueSlot={<DueCount collectionId={collection.id} />}
                    actions={
                      <CollectionActions
                        collection={collection}
                        displayName={displayName}
                        locale={locale}
                        afterDelete="refresh"
                        compact
                      />
                    }
                  />
                );
              }}
            />
          </div>
        </DueCountsProvider>
      </StatusProvider>
      {allEmpty ? (
        <Card className="mt-12 border border-dashed ring-0">
          <CardContent className="flex flex-col items-center gap-4 text-center">
            <div aria-hidden="true" data-motion="empty-art">
              <CardFan />
            </div>
            <p className="text-sm text-muted-foreground">{t("emptyBody")}</p>
            <Button asChild variant="outline" size="lg" className="max-md:h-11">
              <Link href={`/${locale}/analyze`}>{t("emptyCta")}</Link>
            </Button>
          </CardContent>
        </Card>
      ) : null}
    </main>
  );
}

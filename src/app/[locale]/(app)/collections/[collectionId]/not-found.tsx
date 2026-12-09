import Link from "next/link";
import { getLocale, getTranslations } from "next-intl/server";
import { Button } from "@/components/ui/button";
import { Mascot } from "@/features/illustration/Mascot";

/**
 * Segment not-found page for an unknown, foreign or malformed collection id.
 * The locale comes from the request, since not-found files receive no props.
 */
export default async function CollectionNotFound() {
  const [locale, t] = await Promise.all([getLocale(), getTranslations("collections")]);

  return (
    <main className="mx-auto max-w-3xl px-6 py-8">
      <div className="flex flex-col items-center gap-2 py-12 text-center">
        <div aria-hidden="true" data-motion="empty-art">
          <Mascot mood="think" size={96} />
        </div>
        <h1 className="font-heading text-2xl font-semibold tracking-normal">{t("notFound.title")}</h1>
        <p className="text-sm text-muted-foreground">{t("notFound.body")}</p>
        <Button asChild variant="outline" size="lg" className="mt-4 max-md:h-11">
          <Link href={`/${locale}/collections`}>{t("back")}</Link>
        </Button>
      </div>
    </main>
  );
}

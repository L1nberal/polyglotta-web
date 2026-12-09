"use client";

import { useEffect, useRef } from "react";
import Link from "next/link";
import { useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import { Mascot } from "@/features/illustration/Mascot";
import { NextReviewLine } from "./StudySummary";
import type { StudySummary } from "./types";

type StudyEmptyStateProps = {
  variant: "no-cards" | "nothing-due" | "limit";
  summary: StudySummary | null;
  collectionId: string;
  locale: string;
  timeZone: string;
};

/**
 * The three screens that are not a finished session (D-20): a collection with
 * no cards, one with nothing due, and one at its daily limit. None of them
 * offers study ahead, extra new cards or a progress reset.
 */
export function StudyEmptyState({
  variant,
  summary,
  collectionId,
  locale,
  timeZone,
}: StudyEmptyStateProps) {
  const t = useTranslations("study");
  const collectionsT = useTranslations("collections");
  const headingRef = useRef<HTMLHeadingElement>(null);
  const collectionHref = `/${locale}/collections/${collectionId}`;
  const copyKey =
    variant === "no-cards" ? "noCards" : variant === "nothing-due" ? "nothingDue" : "limit";

  useEffect(() => {
    headingRef.current?.focus();
  }, []);

  return (
    <div className="flex flex-col gap-4 py-12">
      <span data-motion="empty-art" className="inline-flex self-start">
        <Mascot mood="think" size={96} />
      </span>
      <h2
        ref={headingRef}
        tabIndex={-1}
        className="font-heading text-2xl font-semibold tracking-normal outline-none"
      >
        {t(`empty.${copyKey}.title`)}
      </h2>
      <p className="break-words text-sm text-muted-foreground">{t(`empty.${copyKey}.body`)}</p>
      {variant === "nothing-due" && summary?.nextDue ? (
        <div className="break-words">
          <NextReviewLine nextDue={summary.nextDue} timeZone={timeZone} />
        </div>
      ) : null}
      <div className="flex flex-col gap-2 sm:flex-row">
        <Button asChild size="lg" className="max-sm:h-11 max-sm:w-full">
          <Link href={collectionHref}>
            {variant === "no-cards" ? t("empty.noCards.cta") : t("back")}
          </Link>
        </Button>
        {variant === "no-cards" ? (
          <Button asChild variant="outline" size="lg" className="max-sm:h-11 max-sm:w-full">
            <Link href={`/${locale}/analyze`}>{collectionsT("emptyCta")}</Link>
          </Button>
        ) : null}
      </div>
    </div>
  );
}

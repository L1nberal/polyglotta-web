"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useFormatter, useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { ConfettiBurst } from "@/features/illustration/ConfettiBurst";
import { Mascot } from "@/features/illustration/Mascot";
import { Sparkle } from "@/features/illustration/Sparkle";
import { localDayDiff, nextReviewKind } from "./next-review";
import type { EmptyReason, StudySummary as StudySummaryData } from "./types";

type NextReviewLineProps = {
  nextDue: StudySummaryData["nextDue"];
  /** The learner's IANA zone; the app default zone is UTC, so it is passed explicitly. */
  timeZone: string;
};

/** The next-review sentence: later today, tomorrow or in N days with a medium date (D-20). */
export function NextReviewLine({ nextDue, timeZone }: NextReviewLineProps) {
  const t = useTranslations("study");
  const format = useFormatter();
  const [now] = useState(() => new Date());

  if (!nextDue) {
    return <p className="text-base">{t("summary.nextNone")}</p>;
  }

  const at = new Date(nextDue.at);
  const cards = t("summary.cards", { count: nextDue.count });
  const diff = localDayDiff(now, at, timeZone);
  const kind = nextReviewKind(diff);

  if (kind === "today") {
    return <p className="text-base">{t("summary.nextToday", { cards })}</p>;
  }

  if (kind === "tomorrow") {
    return <p className="text-base">{t("summary.nextTomorrow", { cards })}</p>;
  }

  return (
    <p className="text-base">
      {t("summary.nextDays", {
        days: diff,
        date: format.dateTime(at, { dateStyle: "medium", timeZone }),
        cards,
      })}
    </p>
  );
}

type StudySummaryProps = {
  summary: StudySummaryData | null;
  emptyReason: EmptyReason | null;
  /** Ratings applied in this page visit; the limit note only follows real work. */
  ratedThisVisit: number;
  collectionId: string;
  locale: string;
  timeZone: string;
};

/**
 * The end of the queue (D-20): what was studied today, how well, and when the
 * next review comes. No control offers study ahead, extra new cards or a reset.
 */
export function StudySummary({
  summary,
  emptyReason,
  collectionId,
  locale,
  timeZone,
}: StudySummaryProps) {
  const t = useTranslations("study");
  const collectionsT = useTranslations("collections");
  const format = useFormatter();
  const headingRef = useRef<HTMLHeadingElement>(null);
  const data = summary ?? { studied: 0, correctPercent: 0, nextDue: null };

  useEffect(() => {
    headingRef.current?.focus();
  }, []);

  return (
    <div data-motion="study-summary" className="flex flex-col gap-4 py-12">
      <div className="relative mx-auto flex h-24 w-48 items-center justify-center">
        <ConfettiBurst data-motion="confetti" className="absolute inset-0" />
        <Sparkle size={24} tone="sun" className="absolute left-3 top-2" />
        <Sparkle size={16} tone="coral" className="absolute bottom-4 right-5" />
        <span data-motion="summary-mascot" className="inline-flex">
          <Mascot mood="cheer" size={96} />
        </span>
      </div>
      <h2
        ref={headingRef}
        tabIndex={-1}
        className="font-heading text-2xl font-semibold tracking-normal outline-none"
      >
        {t("summary.title")}
      </h2>
      <Card className="p-4">
        {data.studied > 0 ? (
          <div className="grid grid-cols-2 gap-4">
            <div data-motion="stat-tile" className="min-w-0 rounded-2xl bg-teal-tint p-4 text-foreground">
              <p className="text-sm">{t("summary.studied")}</p>
              <p className="text-2xl font-semibold">{data.studied}</p>
            </div>
            <div data-motion="stat-tile" className="min-w-0 rounded-2xl bg-sun-tint p-4 text-foreground">
              <p className="text-sm">{t("summary.correct")}</p>
              <p className="text-2xl font-semibold">
                {format.number(data.correctPercent / 100, { style: "percent" })}
              </p>
            </div>
          </div>
        ) : null}
        <div className="flex min-w-0 flex-col gap-1 break-words">
          <p className="text-sm font-semibold">{t("summary.next")}</p>
          <NextReviewLine nextDue={data.nextDue} timeZone={timeZone} />
        </div>
        {emptyReason === "limit-reached" ? (
          <p className="text-sm text-muted-foreground">{t("summary.limitNote")}</p>
        ) : null}
      </Card>
      <div className="flex flex-col gap-2 sm:flex-row">
        <Button asChild size="lg" className="max-sm:h-11 max-sm:w-full">
          <Link href={`/${locale}/collections/${collectionId}`}>{t("back")}</Link>
        </Button>
        <Button asChild variant="outline" size="lg" className="max-sm:h-11 max-sm:w-full">
          <Link href={`/${locale}/collections`}>{collectionsT("back")}</Link>
        </Button>
      </div>
    </div>
  );
}

"use client";

import { useTranslations } from "next-intl";
import { DemoCard } from "@/features/landing/DemoCard";
import { DemoPassage } from "@/features/landing/DemoPassage";
import { DEMO_CONTENT } from "@/features/landing/demo-content";
import type { Locale } from "@/i18n/routing";

export type TourStepPreviewProps = {
  step: "words" | "save";
  locale: string;
};

/**
 * A small static figure for a centered tour step (UI-SPEC A3): the Words panel and the
 * Save button are not on the idle screen, and the tour never fakes a scan or switches the
 * learner's tab to reach them. It reuses the landing demo components only (never the
 * motion module or GSAP), is hidden from assistive tech and holds nothing focusable.
 */
export function TourStepPreview({ step, locale }: TourStepPreviewProps) {
  const t = useTranslations("landing.demo");
  const content = DEMO_CONTENT[locale as Locale] ?? DEMO_CONTENT.en;

  return (
    <div
      aria-hidden="true"
      data-tour-preview={step}
      className="mt-2 max-w-full overflow-hidden rounded-lg border bg-background p-2 [&_[data-demo-card]]:min-h-0 [&_[data-demo-card]]:p-3 [&>div]:min-h-0"
    >
      {step === "words" ? (
        <DemoPassage content={content} />
      ) : (
        <DemoCard content={content} savedLabel={t("saved")} />
      )}
    </div>
  );
}

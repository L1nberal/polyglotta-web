"use client";

import { useEffect, useId, useRef, useState } from "react";
import { useTranslations } from "next-intl";
import { CheckCircle2, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import type { SupportedLanguage } from "../types";
import { segmentRange } from "./timeLabel";
import type { SegmentSummary } from "./youtube-api";

const NO_PARTS: ReadonlySet<number> = new Set();

type SegmentPickerProps = {
  segments: SegmentSummary[];
  /** The learner's target language, set as `lang` on the transcript text (preview and revealed text). */
  targetLanguage: SupportedLanguage;
  /** Index of the part being analyzed, or null when none is. */
  pickedIndex: number | null;
  /** Parts this browser has already analyzed for the loaded video. */
  scannedIndexes?: ReadonlySet<number>;
  /** True while any request runs: every part is then disabled. */
  busy: boolean;
  /** True once the running analysis has passed the slow threshold. */
  slow: boolean;
  /** Increments each time the learner returns here, so keyboard focus lands on the heading. */
  focusSignal: number;
  /** The part that should take focus when `partFocusCount` rises (the one last tapped). */
  focusIndex: number | null;
  /** Rises after a part failure or a reload, so focus returns to the tapped part (D-15). */
  partFocusCount: number;
  onPick: (index: number) => void;
};

/**
 * One button per part of the video, labelled by its time range (D-02, D-11) with
 * a short preview and a Show text toggle that reveals the part's full text
 * without a scan (G-05-1a). All text renders as React children: previews and
 * part text are third-party content and never reach the DOM as HTML (T-05-12).
 */
export function SegmentPicker({
  segments,
  targetLanguage,
  pickedIndex,
  scannedIndexes = NO_PARTS,
  busy,
  slow,
  focusSignal,
  focusIndex,
  partFocusCount,
  onPick,
}: SegmentPickerProps) {
  const t = useTranslations("analysis.youtube");
  const analysis = useTranslations("analysis");
  const headingRef = useRef<HTMLHeadingElement>(null);
  const buttonRefs = useRef(new Map<number, HTMLButtonElement>());
  // Only a rise counts, so remounting after "Choose another part" never steals focus.
  const seenPartFocus = useRef(partFocusCount);
  const textIdPrefix = useId();
  // Which parts have their full text open. Local only: showing text sends no request (D-09).
  const [shown, setShown] = useState<ReadonlySet<number>>(() => new Set());

  function toggleText(index: number) {
    setShown((current) => {
      const next = new Set(current);

      if (next.has(index)) next.delete(index);
      else next.add(index);

      return next;
    });
  }

  useEffect(() => {
    if (focusSignal > 0) headingRef.current?.focus();
  }, [focusSignal]);

  useEffect(() => {
    if (partFocusCount > seenPartFocus.current && focusIndex !== null) {
      buttonRefs.current.get(focusIndex)?.focus();
    }
    seenPartFocus.current = partFocusCount;
  }, [partFocusCount, focusIndex]);

  return (
    <section className="flex flex-col gap-4">
      <div className="flex flex-col gap-1">
        <h2
          ref={headingRef}
          tabIndex={-1}
          className="font-heading text-base font-semibold tracking-normal outline-none"
        >
          {t("pickerTitle")}
        </h2>
        <p className="text-sm text-muted-foreground">{t("pickerHint")}</p>
      </div>
      <ul className="flex flex-col gap-2">
        {segments.map((segment) => {
          const range = segmentRange(segment.startSec, segment.endSec);
          const isShown = shown.has(segment.index);
          const textId = `${textIdPrefix}-text-${segment.index}`;
          const labelValues = { number: segment.index + 1, range };
          const scanning = pickedIndex === segment.index;
          const scanned = !scanning && scannedIndexes.has(segment.index);
          const stateLabel = scanning ? t("segmentScanning") : scanned ? t("segmentScanned") : null;

          return (
            <li key={segment.index} className="flex flex-col gap-1">
              <Button
                ref={(node: HTMLButtonElement | null) => {
                  if (node) buttonRefs.current.set(segment.index, node);
                  else buttonRefs.current.delete(segment.index);
                }}
                type="button"
                variant="outline"
                disabled={busy}
                aria-label={
                  stateLabel
                    ? `${t("segmentLabel", labelValues)}, ${stateLabel}`
                    : t("segmentLabel", labelValues)
                }
                aria-busy={scanning || undefined}
                data-segment-state={scanning ? "scanning" : scanned ? "scanned" : undefined}
                onClick={() => onPick(segment.index)}
                className={`h-auto w-full flex-col items-start gap-1 whitespace-normal rounded-2xl px-4 py-2 text-left focus-visible:ring-ring/80 ${
                  scanning
                    ? "border-primary bg-primary/5 ring-2 ring-primary/30 disabled:opacity-100"
                    : scanned
                      ? "border-primary/40 bg-primary/[0.03]"
                      : ""
                }`}
              >
                <span className="flex w-full items-center justify-between gap-2">
                  <span className="text-sm font-semibold tabular-nums">{range}</span>
                  {scanning ? (
                    <span className="inline-flex items-center gap-1 text-xs font-medium text-primary">
                      <Loader2 aria-hidden className="size-3.5 animate-spin" />
                      {t("segmentScanning")}
                    </span>
                  ) : scanned ? (
                    <span className="inline-flex items-center gap-1 text-xs font-medium text-primary">
                      <CheckCircle2 aria-hidden className="size-3.5" />
                      {t("segmentScanned")}
                    </span>
                  ) : null}
                </span>
                <span
                  lang={targetLanguage}
                  className="line-clamp-2 break-words text-sm font-normal text-muted-foreground"
                >
                  {segment.preview}
                </span>
              </Button>
              <Button
                type="button"
                variant="ghost"
                aria-expanded={isShown}
                aria-controls={textId}
                aria-label={t(isShown ? "hideTextLabel" : "showTextLabel", labelValues)}
                onClick={() => toggleText(segment.index)}
                className="self-start max-md:min-h-11"
              >
                {t(isShown ? "hideText" : "showText")}
              </Button>
              {isShown ? (
                <p
                  id={textId}
                  lang={targetLanguage}
                  className={`whitespace-pre-line break-words text-base text-foreground ${
                    targetLanguage === "zh" ? "leading-7" : "leading-6"
                  }`}
                >
                  {segment.text}
                </p>
              ) : null}
            </li>
          );
        })}
      </ul>
      {pickedIndex !== null ? (
        <p role="status" className="text-sm text-muted-foreground">
          {slow ? analysis("statusSlow") : t("analyzing")}
        </p>
      ) : null}
    </section>
  );
}

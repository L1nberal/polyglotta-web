"use client";

import { useEffect, useId, useRef } from "react";
import type { FormEvent } from "react";
import { useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import type { DetectedLanguage, SupportedLanguage } from "../types";
import { maxPassageCodePoints } from "../useAnalysis";
import { SegmentPicker } from "./SegmentPicker";
import { VideoHeader } from "./VideoHeader";
import type { YouTubeNotice, YouTubePhase } from "./useYouTubeVideo";
import type { Transcript, TranscriptProgress } from "./youtube-api";
import { youtubeErrorMessage } from "./youtube-errors";
import type { YouTubeErrorMessage } from "./youtube-errors";

type YouTubePanelProps = {
  url: string;
  onUrlChange: (value: string) => void;
  onLoad: () => void;
  /** Re-sends the link after a failure that may pass on its own (Try again). */
  onRetry: () => void;
  phase: YouTubePhase;
  /** Finished parts of a long video while it loads, or null. */
  progress?: TranscriptProgress | null;
  transcript: Transcript | null;
  /** Name of the learner's target language, for the messages that name it. */
  targetName: string;
  /** The learner's target language, for the `lang` of transcript text. */
  targetLanguage: SupportedLanguage;
  /** Stable code of the failed transcript load being shown, or null. */
  loadErrorCode: string | null;
  /** Stable code of the failed part analysis being shown, or null. */
  partErrorCode: string | null;
  /** Language the failed part was detected as, when the server said. */
  partDetected: DetectedLanguage | null;
  /** Non-error line under the picker (the captions were reloaded). */
  notice: YouTubeNotice;
  /** Changes on every load failure so focus returns to the link field each time. */
  failureCount: number;
  /** Changes on every part failure or reload so focus returns to the tapped part. */
  partFailureCount: number;
  /** The part the learner last tapped. */
  lastPickedIndex: number | null;
  pickedIndex: number | null;
  /** Parts already analyzed for the loaded video. */
  scannedIndexes?: ReadonlySet<number>;
  /** True while a part is being analyzed (drives every part button and the load button). */
  analyzing: boolean;
  slow: boolean;
  focusSignal: number;
  onPick: (index: number) => void;
};

/**
 * The video entry: a labelled link field, the load button, its status and error
 * lines, the video header and the part picker once a transcript is loaded. It
 * makes no request; everything arrives through props from the workspace (D-12,
 * D-13). Every failure is a localized message resolved from its stable code, and
 * the link stays in the field (D-15).
 */
export function YouTubePanel({
  url,
  onUrlChange,
  onLoad,
  onRetry,
  phase,
  progress = null,
  transcript,
  targetName,
  targetLanguage,
  loadErrorCode,
  partErrorCode,
  partDetected,
  notice,
  failureCount,
  partFailureCount,
  lastPickedIndex,
  pickedIndex,
  scannedIndexes,
  analyzing,
  slow,
  focusSignal,
  onPick,
}: YouTubePanelProps) {
  const t = useTranslations("analysis.youtube");
  const analysis = useTranslations("analysis");
  const languages = useTranslations("languageNames");
  const inputId = useId();
  const errorId = useId();
  const inputRef = useRef<HTMLInputElement>(null);
  const loading = phase === "loading";
  const busy = loading || analyzing;
  const hasError = loadErrorCode !== null && !busy;
  const canLoad = url.trim().length > 0 && !busy;
  // Focus returns to the field only when a failure is new, never merely because the
  // panel mounted again after "Choose another part".
  const seenFailures = useRef(failureCount);

  useEffect(() => {
    if (failureCount > seenFailures.current) inputRef.current?.focus();
    seenFailures.current = failureCount;
  }, [failureCount]);

  /** Catalog copy for a mapped error; the target and detected languages are named in the learner's tongue. */
  function messageText(message: YouTubeErrorMessage): string {
    const values = {
      target: targetName,
      detected: message.detected ? languages(message.detected) : "",
      max: maxPassageCodePoints(targetLanguage),
    };

    return message.namespace === "analysis"
      ? analysis(message.key, values)
      : t(message.key, values);
  }

  const loadError = hasError ? youtubeErrorMessage(loadErrorCode) : null;
  // An expired answer is covered by the notice line, never shown as an error.
  const showPartError =
    partErrorCode !== null &&
    partErrorCode !== "YOUTUBE_TRANSCRIPT_EXPIRED" &&
    transcript !== null &&
    !busy;
  const partError = showPartError ? youtubeErrorMessage(partErrorCode, partDetected) : null;

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (canLoad) onLoad();
  }

  return (
    <div className="flex flex-col gap-6">
      <form onSubmit={handleSubmit} aria-busy={busy} className="flex flex-col gap-4">
        <p className="break-words text-sm text-muted-foreground">{t("body")}</p>
        <div className="flex flex-col gap-2">
          <Label htmlFor={inputId}>{t("urlLabel")}</Label>
          <Input
            ref={inputRef}
            id={inputId}
            type="url"
            inputMode="url"
            autoComplete="off"
            value={url}
            readOnly={loading}
            aria-invalid={hasError}
            aria-describedby={hasError ? errorId : undefined}
            placeholder={t("urlPlaceholder")}
            onChange={(event) => onUrlChange(event.target.value)}
          />
        </div>
        {loading ? (
          <p role="status" className="text-sm text-muted-foreground">
            {/* A short video is one part: "0 of 1" would say nothing. */}
            {progress && progress.total > 1
              ? t("loadingProgress", { done: progress.done, total: progress.total })
              : t("loadingHint")}
          </p>
        ) : null}
        {loadError ? (
          <p id={errorId} role="alert" className="text-sm text-destructive">
            {messageText(loadError)}
          </p>
        ) : null}
        <div className="flex items-center justify-end gap-2">
          {loadError?.retry ? (
            <Button type="button" variant="outline" size="lg" className="h-11 md:h-9" onClick={onRetry}>
              {t("retry")}
            </Button>
          ) : null}
          <Button type="submit" size="lg" data-tour="scan" className="h-11 md:h-9" disabled={!canLoad}>
            {loading ? t("loading") : t("load")}
          </Button>
        </div>
      </form>
      {transcript ? (
        <>
          <VideoHeader
            videoId={transcript.videoId}
            title={transcript.title}
            channel={transcript.channel}
            autoGenerated={transcript.autoGenerated}
          />
          <div className="flex flex-col gap-3">
            <SegmentPicker
              segments={transcript.segments}
              targetLanguage={targetLanguage}
              pickedIndex={pickedIndex}
              scannedIndexes={scannedIndexes}
              busy={busy}
              slow={slow}
              focusSignal={focusSignal}
              focusIndex={lastPickedIndex}
              partFocusCount={partFailureCount}
              onPick={onPick}
            />
            {notice === "expired" && !busy ? (
              <p role="status" className="text-sm text-muted-foreground">
                {t("errors.expired")}
              </p>
            ) : null}
            {partError ? (
              <p role="alert" className="text-sm text-destructive">
                {messageText(partError)}
              </p>
            ) : null}
          </div>
        </>
      ) : null}
    </div>
  );
}

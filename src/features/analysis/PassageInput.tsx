"use client";

import { useEffect, useId, useRef } from "react";
import type { KeyboardEvent } from "react";
import { useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { analysisErrorKey } from "./analysis-errors";
import { ScanOverlay } from "./ScanOverlay";
import type { DetectedLanguage, SupportedLanguage } from "./types";
import { maxPassageCodePoints } from "./useAnalysis";

type PassageInputProps = {
  value: string;
  onChange: (value: string) => void;
  onScan: () => void;
  scanning: boolean;
  /** True once a scan has run past the slow threshold. */
  slow: boolean;
  targetLanguage: SupportedLanguage;
  targetName: string;
  /** Stable API code of the last failure, or null when none is showing. */
  errorCode: string | null;
  detected: DetectedLanguage | null;
  /** Changes on every failure so focus returns to the textarea each time. */
  failureCount: number;
};

/**
 * The paste surface: label, textarea, status, error, counter and the single
 * filled Scan button. Scan stays disabled while the trimmed value is empty
 * (UI E1). Every error is a localized message rendered from its code.
 */
export function PassageInput({
  value,
  onChange,
  onScan,
  scanning,
  slow,
  targetLanguage,
  targetName,
  errorCode,
  detected,
  failureCount,
}: PassageInputProps) {
  const t = useTranslations("analysis");
  const languages = useTranslations("languageNames");
  const textareaId = useId();
  const errorId = useId();
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const count = [...value].length;
  const canScan = value.trim().length > 0 && !scanning;
  const max = maxPassageCodePoints(targetLanguage);
  const overLimit = count > max;
  const hasError = errorCode !== null && !scanning;

  // Keep focus on the textarea after every failed scan; the button that was
  // clicked is disabled while the request runs, so focus would otherwise drop.
  useEffect(() => {
    if (failureCount > 0) textareaRef.current?.focus();
  }, [failureCount]);

  function errorMessage(): string {
    const { key, detected: detectedLanguage } = analysisErrorKey(errorCode, detected);

    if (key === "errors.mismatch" && detectedLanguage) {
      return t(key, { detected: languages(detectedLanguage), target: targetName });
    }

    if (key === "errors.mismatchOther") return t(key, { target: targetName });

    return t(key, { max });
  }

  function handleKeyDown(event: KeyboardEvent<HTMLTextAreaElement>) {
    if (event.key === "Enter" && (event.metaKey || event.ctrlKey)) {
      event.preventDefault();
      if (canScan) onScan();
    }
  }

  return (
    <div className="flex flex-col gap-4">
      <Label htmlFor={textareaId}>{t("inputLabel", { target: targetName })}</Label>
      <div className="relative">
        <Textarea
          ref={textareaRef}
          id={textareaId}
          lang={targetLanguage}
          value={value}
          readOnly={scanning}
          aria-busy={scanning}
          aria-invalid={hasError}
          aria-describedby={hasError ? errorId : undefined}
          placeholder={t("placeholder", { target: targetName })}
          onChange={(event) => onChange(event.target.value)}
          onKeyDown={handleKeyDown}
          className={`min-h-64 max-h-[60vh] resize-y overflow-y-auto break-words ${
            targetLanguage === "zh" ? "leading-7" : "leading-6"
          }`}
        />
        {scanning ? <ScanOverlay /> : null}
      </div>
      {scanning ? (
        <div className="flex items-center gap-2">
          <p role="status" className="text-sm text-muted-foreground">
            {slow ? t("statusSlow") : t("statusScanning")}
          </p>
          <span aria-hidden="true" className="flex items-center gap-1">
            {["[animation-delay:0ms]", "[animation-delay:150ms]", "[animation-delay:300ms]"].map(
              (delay) => (
                <span
                  key={delay}
                  className={`size-1.5 rounded-full bg-primary motion-safe:animate-dot-bounce ${delay}`}
                />
              ),
            )}
          </span>
        </div>
      ) : null}
      {hasError ? (
        <p id={errorId} role="alert" className="text-sm text-destructive">
          {errorMessage()}
        </p>
      ) : null}
      <div className="flex items-center justify-between gap-4">
        <p className={`text-sm ${overLimit ? "text-destructive" : "text-muted-foreground"}`}>
          {t("counter", { count, max })}
        </p>
        <Button
          type="button"
          size="lg"
          data-tour="scan"
          className="h-11 md:h-9"
          disabled={!canScan}
          onClick={onScan}
        >
          {scanning ? t("scanning") : t("scan")}
        </Button>
      </div>
    </div>
  );
}

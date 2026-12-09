"use client";

import { useEffect, useRef } from "react";
import { useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import { studyErrorKey } from "./study-errors";

type StudyErrorBlockProps = {
  /** Stable API code; the server's text is never shown (T-04-26). */
  code: string;
  /** When given, an outline Try again button repeats the failed request and takes focus on mount. */
  onRetry?: () => void;
};

/** A failed study request: the catalog message for the code and an optional focused retry. */
export function StudyErrorBlock({ code, onRetry }: StudyErrorBlockProps) {
  const t = useTranslations("study");
  const retryRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    retryRef.current?.focus();
  }, []);

  return (
    <div role="alert" className="flex flex-col items-start gap-4 rounded-lg border p-4 text-sm text-destructive">
      <p className="break-words">{t(studyErrorKey(code))}</p>
      {onRetry ? (
        <Button ref={retryRef} type="button" variant="outline" className="max-sm:h-11 max-sm:w-full" onClick={onRetry}>
          {t("retry")}
        </Button>
      ) : null}
    </div>
  );
}

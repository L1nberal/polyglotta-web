"use client";

import { useEffect, useRef } from "react";
import { Ban, CircleAlert, Copy } from "lucide-react";
import { useTranslations } from "next-intl";
import { SummaryLine } from "./ImportPreviewStep";
import type { ImportResult } from "./transfer-api";

type ImportDoneStepProps = {
  result: ImportResult;
  /** The collection's display name, or the typed new name. */
  targetName: string;
};

/**
 * Step 3 body: the actual outcome. `added` 0 is a normal result with its own
 * copy, never a success tone or a dead end. Skipped counts use past-tense
 * lines and are left out at 0. Focus lands on the result so it is announced.
 */
export function ImportDoneStep({ result, targetName }: ImportDoneStepProps) {
  const t = useTranslations("collections");
  const resultRef = useRef<HTMLDivElement>(null);
  const { summary } = result;

  useEffect(() => {
    resultRef.current?.focus();
  }, []);

  return (
    <div ref={resultRef} tabIndex={-1} className="flex flex-col gap-2 outline-none">
      <p role="status" className="min-w-0 break-words text-sm font-semibold text-foreground">
        {t("transfer.import.done", { count: result.added, name: targetName })}
      </p>
      {summary.duplicates > 0 ? (
        <SummaryLine icon={<Copy />}>
          {t("transfer.import.result.duplicates", { count: summary.duplicates })}
        </SummaryLine>
      ) : null}
      {summary.invalid > 0 ? (
        <SummaryLine icon={<CircleAlert />}>
          {t("transfer.import.result.invalid", { count: summary.invalid })}
        </SummaryLine>
      ) : null}
      {summary.overCapacity > 0 ? (
        <SummaryLine icon={<Ban />}>
          {t("transfer.import.result.overCapacity", { count: summary.overCapacity })}
        </SummaryLine>
      ) : null}
    </div>
  );
}

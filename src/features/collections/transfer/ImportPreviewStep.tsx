"use client";

import { useEffect, useRef } from "react";
import type { ReactNode } from "react";
import { Ban, Check, CircleAlert, Copy } from "lucide-react";
import { useTranslations } from "next-intl";
import { cn } from "cn";
import type { SupportedLanguage } from "@/features/analysis/types";
import { ImportRowLists } from "./ImportRowLists";
import type { ImportTargetMode } from "./importFlow";
import type { ImportReport } from "./transfer-api";

type ImportPreviewStepProps = {
  report: ImportReport;
  fileName: string;
  targetMode: ImportTargetMode;
  /** The collection's display name, or the typed new name. */
  targetName: string;
  targetLanguage: SupportedLanguage;
  /** Catalog copy for a failed confirm; null when there is none. */
  errorMessage: string | null;
};

/** One icon-plus-sentence line; the icon is decoration, the sentence carries the meaning. */
export function SummaryLine({
  icon,
  strong = false,
  children,
}: {
  icon: ReactNode;
  strong?: boolean;
  children: ReactNode;
}) {
  return (
    <p className={cn("flex items-start gap-2 text-sm text-foreground", strong && "font-semibold")}>
      <span aria-hidden="true" className="mt-1 shrink-0 [&_svg]:size-4">
        {icon}
      </span>
      <span className="min-w-0 break-words">{children}</span>
    </p>
  );
}

/**
 * Step 2 body: where the cards go, what the file will do, then the row lists.
 * Focus moves to the context lines when the step appears so a screen reader
 * hears the file and the target first.
 */
export function ImportPreviewStep({
  report,
  fileName,
  targetMode,
  targetName,
  targetLanguage,
  errorMessage,
}: ImportPreviewStepProps) {
  const t = useTranslations("collections");
  const contextRef = useRef<HTMLDivElement>(null);
  const { summary } = report;

  useEffect(() => {
    contextRef.current?.focus();
  }, []);

  return (
    <>
      <div ref={contextRef} tabIndex={-1} className="flex flex-col gap-1 text-sm outline-none">
        <p className="min-w-0 break-all">
          {t.rich("transfer.import.fileSummary", {
            file: fileName,
            count: summary.total,
            b: (chunks) => <span className="font-semibold">{chunks}</span>,
          })}
        </p>
        <p className="min-w-0 break-words">
          {t(targetMode === "existing" ? "transfer.import.target.existing" : "transfer.import.target.new", {
            name: targetName,
          })}
        </p>
      </div>
      <div className="flex flex-col gap-2 rounded-lg border border-border p-4">
        <SummaryLine icon={<Check />} strong>
          {t("transfer.import.summary.toAdd", { count: summary.toAdd })}
        </SummaryLine>
        {summary.duplicates > 0 ? (
          <SummaryLine icon={<Copy />}>
            {t("transfer.import.summary.duplicates", { count: summary.duplicates })}
          </SummaryLine>
        ) : null}
        {summary.invalid > 0 ? (
          <SummaryLine icon={<CircleAlert />}>
            {t("transfer.import.summary.invalid", { count: summary.invalid })}
          </SummaryLine>
        ) : null}
        {summary.overCapacity > 0 ? (
          <SummaryLine icon={<Ban />}>
            {t("transfer.import.summary.overCapacity", { count: summary.overCapacity })}
          </SummaryLine>
        ) : null}
      </div>
      {summary.toAdd === 0 ? (
        <p role="status" className="text-sm text-foreground">
          {t("transfer.import.nothingToAdd")}
        </p>
      ) : null}
      <ImportRowLists report={report} targetLanguage={targetLanguage} />
      {errorMessage ? (
        <p role="alert" className="break-words text-sm text-destructive">
          {errorMessage}
        </p>
      ) : null}
    </>
  );
}

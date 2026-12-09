"use client";

import type { ReactNode } from "react";
import { ChevronRight } from "lucide-react";
import { useTranslations } from "next-intl";
import { cn } from "cn";
import type { SupportedLanguage } from "@/features/analysis/types";
import { rowIssueKey } from "./transfer-errors";
import type { ImportReport } from "./transfer-api";

/** Fields that have a label in the catalog; a field outside it shows the reason alone. */
const FIELD_LABELS = new Set(["word", "lemma", "phonetic", "pos", "level", "meaning", "example"]);

type ImportRowListsProps = {
  report: ImportReport;
  /** Language of the row words (`lang` attribute). */
  targetLanguage: SupportedLanguage;
};

type ListSectionProps = {
  heading: string;
  open: boolean;
  /** How many exist beyond the entries shown (the server sends at most 50 per list). */
  more: number;
  children: ReactNode;
};

function ListSection({ heading, open, more, children }: ListSectionProps) {
  const t = useTranslations("collections");

  return (
    <details open={open} className="group">
      <summary className="flex min-h-11 cursor-pointer list-none items-center gap-2 rounded-lg text-sm font-semibold outline-none hover:bg-accent focus-visible:ring-3 focus-visible:ring-ring/80 md:min-h-8 [&::-webkit-details-marker]:hidden">
        <ChevronRight aria-hidden="true" className="size-4 shrink-0 group-open:rotate-90" />
        {heading}
      </summary>
      <ul className="flex flex-col gap-2 pt-1">{children}</ul>
      {more > 0 ? (
        <p className="pt-2 text-sm text-muted-foreground">{t("transfer.import.lists.more", { count: more })}</p>
      ) : null}
    </details>
  );
}

function Entry({ row, children }: { row: number; children?: ReactNode }) {
  const t = useTranslations("collections");

  return (
    <li className="flex flex-wrap items-baseline gap-x-2 gap-y-1 text-sm">
      <span className="font-semibold">{t("transfer.import.row", { row })}</span>
      {children}
    </li>
  );
}

/**
 * The server's row lists in row order, problems first: invalid and over-limit
 * rows start open, duplicates and rows to add start collapsed. A list with no
 * entries is not rendered. Row words are the learner's own text, rendered as
 * React text with the target language.
 */
export function ImportRowLists({ report, targetLanguage }: ImportRowListsProps) {
  const t = useTranslations("collections");
  const { summary, lists } = report;

  const word = (text: string) => (
    <span lang={targetLanguage} className={cn("min-w-0 break-words", targetLanguage === "zh" && "leading-7")}>
      {text}
    </span>
  );

  return (
    <>
      {lists.invalid.length > 0 ? (
        <ListSection
          open
          heading={t("transfer.import.lists.invalid", { count: summary.invalid })}
          more={summary.invalid - lists.invalid.length}
        >
          {lists.invalid.map((issue, index) => (
            <Entry key={`${issue.row}-${issue.field}-${index}`} row={issue.row}>
              <span className="min-w-0 break-words text-muted-foreground">
                {FIELD_LABELS.has(issue.field)
                  ? t("transfer.import.issueLine", {
                      field: t(`transfer.import.fields.${issue.field}`),
                      reason: t(rowIssueKey(issue.code)),
                    })
                  : t(rowIssueKey(issue.code))}
              </span>
            </Entry>
          ))}
        </ListSection>
      ) : null}
      {lists.overCapacity.length > 0 ? (
        <ListSection
          open
          heading={t("transfer.import.lists.overCapacity", { count: summary.overCapacity })}
          more={summary.overCapacity - lists.overCapacity.length}
        >
          {lists.overCapacity.map((entry) => (
            <Entry key={entry.row} row={entry.row}>
              {word(entry.word)}
            </Entry>
          ))}
        </ListSection>
      ) : null}
      {lists.duplicates.length > 0 ? (
        <ListSection
          open={false}
          heading={t("transfer.import.lists.duplicates", { count: summary.duplicates })}
          more={summary.duplicates - lists.duplicates.length}
        >
          {lists.duplicates.map((entry) => (
            <Entry key={entry.row} row={entry.row}>
              {word(entry.word)}
              <span className="text-muted-foreground">{t(`transfer.import.kinds.${entry.kind}`)}</span>
            </Entry>
          ))}
        </ListSection>
      ) : null}
      {lists.toAdd.length > 0 ? (
        <ListSection
          open={false}
          heading={t("transfer.import.lists.toAdd", { count: summary.toAdd })}
          more={summary.toAdd - lists.toAdd.length}
        >
          {lists.toAdd.map((entry) => (
            <Entry key={entry.row} row={entry.row}>
              {word(entry.word)}
            </Entry>
          ))}
        </ListSection>
      ) : null}
    </>
  );
}

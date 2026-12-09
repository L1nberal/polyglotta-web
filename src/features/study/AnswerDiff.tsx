"use client";

import { useId } from "react";
import { useTranslations } from "next-intl";
import type { SupportedLanguage } from "@/features/analysis/types";
import { diffAnswer, type DiffCell, type DiffChange } from "./answer-check";

type AnswerDiffProps = {
  /** What the learner typed; empty or whitespace-only shows only the correct row (D-10). */
  typed: string;
  /** The accepted form the answer was graded against. */
  expected: string;
  targetLanguage: SupportedLanguage;
};

/** Marks never rely on colour alone: strike-through on the learner's row, weight plus underline on the correct row. */
const TYPED_MARK = "text-destructive line-through decoration-2";
const EXPECTED_MARK = "font-semibold text-foreground underline decoration-2 underline-offset-4";

function Row({
  label,
  cells,
  plain,
  markClass,
  targetLanguage,
}: {
  label: string;
  cells: DiffCell[];
  plain: string;
  markClass: string;
  targetLanguage: SupportedLanguage;
}) {
  return (
    <div className="flex min-w-0 flex-col gap-1">
      <p className="text-sm font-semibold">{label}</p>
      <p
        role="img"
        aria-label={plain}
        lang={targetLanguage}
        className="min-w-0 break-words text-base"
      >
        {cells.map((cell, index) => (
          <span key={index} aria-hidden="true" className={cell.changed ? markClass : undefined}>
            {cell.char}
          </span>
        ))}
      </p>
    </div>
  );
}

/**
 * The answer comparison (STUDY-02, D-06): the learner's row and the correct row
 * with the differing characters marked, plus one visually hidden sentence that
 * lists the differences for screen readers. Characters are React text in spans,
 * never HTML.
 */
export function AnswerDiff({ typed, expected, targetLanguage }: AnswerDiffProps) {
  const t = useTranslations("study");
  const summaryId = useId();
  const diff = diffAnswer(typed, expected, targetLanguage);
  const showTyped = typed.trim() !== "";
  const typedPlain = diff.typed.map((cell) => cell.char).join("");
  const expectedPlain = diff.expected.map((cell) => cell.char).join("");

  function describe(change: DiffChange): string {
    return t(`reveal.diff.${change.kind}`, {
      typed: change.typed ?? "",
      expected: change.expected ?? "",
    });
  }

  const hasChanges = showTyped && diff.changes.length > 0;

  return (
    <div
      className="flex min-w-0 flex-col gap-2"
      aria-describedby={hasChanges ? summaryId : undefined}
    >
      {showTyped ? (
        <Row
          label={t("reveal.yours")}
          cells={diff.typed}
          plain={typedPlain}
          markClass={TYPED_MARK}
          targetLanguage={targetLanguage}
        />
      ) : null}
      <Row
        label={t("reveal.correct")}
        cells={diff.expected}
        plain={expectedPlain}
        markClass={showTyped ? EXPECTED_MARK : ""}
        targetLanguage={targetLanguage}
      />
      {hasChanges ? (
        <p id={summaryId} className="sr-only">
          {t("reveal.diff.summary", {
            count: diff.changes.length,
            details: diff.changes.map(describe).join("; "),
          })}
        </p>
      ) : null}
    </div>
  );
}

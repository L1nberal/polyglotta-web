"use client";

import { Check, CircleHelp, TriangleAlert, X } from "lucide-react";
import { useTranslations } from "next-intl";
import { CefrBadge } from "@/features/analysis/CefrBadge";
import { levelDisplay } from "@/features/analysis/levels";
import type { Pos, SupportedLanguage } from "@/features/analysis/types";
import { normalizeAnswer, type AnswerCheck, type Verdict } from "./answer-check";
import { AnswerDiff } from "./AnswerDiff";
import type { ClozeResult } from "./cloze";
import type { StudyCard } from "./types";

const VERDICT_ICONS = {
  correct: Check,
  near: TriangleAlert,
  wrong: X,
  skipped: CircleHelp,
} satisfies Record<Verdict, unknown>;

/** Eight spark dots around the verdict icon, one per 45 degrees (decoration only). */
const VERDICT_SPARKS = [0, 45, 90, 135, 180, 225, 270, 315] as const;

type AnswerRevealProps = {
  card: StudyCard;
  /** How the typed answer was graded (D-05, D-06, D-10). */
  check: AnswerCheck;
  /** What the learner typed (may be empty). */
  typed: string;
  cloze: ClozeResult;
  targetLanguage: SupportedLanguage;
  nativeLanguage: SupportedLanguage;
  /** Show the level badge; false while the server's word-level switch is off (G-05-12). */
  showLevel?: boolean;
};

/**
 * The revealed card (STUDY-02): a neutral verdict block (icon plus heading, never
 * colour-only and never the error colour, a wrong answer is not a system error),
 * then headword, phonetic, POS and CEFR badge on one wrapping line, then the
 * meaning and the example. Each part renders only when present (no placeholder,
 * no fake level). The example is left out when the filled cloze sentence above
 * already shows it.
 */
export function AnswerReveal({
  card,
  check,
  typed,
  cloze,
  targetLanguage,
  nativeLanguage,
  showLevel = true,
}: AnswerRevealProps) {
  const t = useTranslations("study");
  const analysisT = useTranslations("analysis");
  const exampleLeading = targetLanguage === "zh" ? "leading-7" : "leading-6";
  const VerdictIcon = VERDICT_ICONS[check.verdict];
  // Other accepted forms (D-02), left out when they are what the learner typed.
  const typedForm = normalizeAnswer(typed, targetLanguage);
  const alsoAccepted = cloze.acceptedAnswers.filter(
    (form) =>
      normalizeAnswer(form, targetLanguage) !== normalizeAnswer(check.expected, targetLanguage) &&
      normalizeAnswer(form, targetLanguage) !== typedForm,
  );

  return (
    <div className="flex min-w-0 flex-col gap-4">
      <div className="flex min-w-0 flex-col gap-1 rounded-lg border border-foreground/40 bg-muted p-4 text-foreground">
        <p className="flex items-center gap-2 text-sm font-semibold">
          <span className="relative inline-flex shrink-0">
            <VerdictIcon
              aria-hidden="true"
              data-motion="verdict-icon"
              data-verdict={check.verdict}
              className="size-4 shrink-0"
            />
            <span
              aria-hidden="true"
              className="pointer-events-none absolute left-1/2 top-1/2 size-0"
            >
              {VERDICT_SPARKS.map((angle) => (
                <span
                  key={angle}
                  data-motion="verdict-spark"
                  data-angle={angle}
                  className="absolute -left-0.5 -top-0.5 size-1 rounded-full bg-foreground opacity-0"
                />
              ))}
            </span>
          </span>
          {t(`verdict.${check.verdict}`)}
        </p>
        {check.verdict === "near" ? (
          <p className="text-sm">
            {check.nearReason === "accents" ? t("verdict.nearAccents") : t("verdict.nearTypo")}
          </p>
        ) : null}
      </div>
      <div className="flex min-w-0 flex-col gap-2">
        <AnswerDiff typed={typed} expected={check.expected} targetLanguage={targetLanguage} />
        {alsoAccepted.length > 0 && check.verdict === "correct" ? (
          <p lang={targetLanguage} className="min-w-0 break-words text-sm text-muted-foreground">
            {t("reveal.alsoAccepted", { forms: alsoAccepted.join(", ") })}
          </p>
        ) : null}
      </div>
      <div className="flex min-w-0 flex-col gap-2">
        <div className="flex flex-wrap items-center gap-x-1 gap-y-1">
          <span lang={targetLanguage} className="min-w-0 break-words text-base font-semibold">
            {card.word}
          </span>
          {card.phonetic ? (
            <span
              lang={targetLanguage}
              className="min-w-0 break-words text-sm text-muted-foreground"
            >
              {card.phonetic}
            </span>
          ) : null}
          {card.pos ? (
            <span className="text-sm text-muted-foreground">
              {analysisT(`posName.${card.pos as Pos}`)}
            </span>
          ) : null}
          {showLevel && card.cefr ? (
            <CefrBadge
              level={card.cefr}
              label={analysisT("cefrLabel", { level: levelDisplay(card.cefr) })}
              className="ml-auto"
            />
          ) : null}
        </div>
        {card.meaning ? (
          <p lang={nativeLanguage} className="min-w-0 break-words text-sm">
            {card.meaning}
          </p>
        ) : null}
        {card.example && cloze.kind === "meaning-only" ? (
          <p
            lang={targetLanguage}
            className={`min-w-0 break-words text-base text-muted-foreground ${exampleLeading}`}
          >
            {card.example}
          </p>
        ) : null}
      </div>
    </div>
  );
}

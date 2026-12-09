import type { ReactNode } from "react";
import { Card as CardShell, CardContent } from "@/components/ui/card";
import { CefrBadge } from "@/features/analysis/CefrBadge";
import type { Level, Pos, SupportedLanguage } from "@/features/analysis/types";
import type { Card } from "./types";

type CardItemProps = {
  card: Card;
  targetLanguage: SupportedLanguage;
  nativeLanguage: SupportedLanguage;
  /** Localized part-of-speech names (analysis.posName.*). */
  posNames: Record<Pos, string>;
  /** Localized CEFR accessible name for a level. */
  cefrLabel: (level: Level) => string;
  /** Show the stored level badge; false while the server's word-level switch is off (G-05-12). */
  showLevel?: boolean;
  /** Right-aligned Edit / Delete row, filled by plan 03-06. */
  actions?: ReactNode;
};

/**
 * One card row (COLL-03). Null POS, level, phonetic, meaning or example are
 * omitted outright: no placeholder, no fake level (D-09). There is no image
 * slot of any kind (D-01). All text is React text, wraps and is never
 * truncated; off-screen rows are skipped by the browser (content-visibility).
 */
export function CardItem({
  card,
  targetLanguage,
  nativeLanguage,
  posNames,
  cefrLabel,
  showLevel = true,
  actions,
}: CardItemProps) {
  const exampleLeading = targetLanguage === "zh" ? "leading-7" : "leading-6";

  return (
    <CardShell
      data-motion="card-row"
      className="gap-2 rounded-2xl [contain-intrinsic-size:auto_160px] [content-visibility:auto]"
    >
      <CardContent className="flex min-w-0 flex-col gap-2">
        <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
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
            <span className="text-sm text-muted-foreground">{posNames[card.pos]}</span>
          ) : null}
          {showLevel && card.cefr ? (
            <CefrBadge level={card.cefr} label={cefrLabel(card.cefr)} className="ml-auto" />
          ) : null}
        </div>
        {card.meaning ? (
          <p lang={nativeLanguage} className="min-w-0 break-words text-sm">
            {card.meaning}
          </p>
        ) : null}
        {card.example ? (
          <p
            lang={targetLanguage}
            className={`min-w-0 break-words text-base text-muted-foreground ${exampleLeading}`}
          >
            {card.example}
          </p>
        ) : null}
        {actions ? <div className="flex justify-end gap-2">{actions}</div> : null}
      </CardContent>
    </CardShell>
  );
}

"use client";

import { useTranslations } from "next-intl";
import type { Pos, SupportedLanguage } from "@/features/analysis/types";
import type { ClozeResult } from "./cloze";
import type { StudyCard } from "./types";

type ClozePromptProps = {
  /** Referenced by the answer input's aria-describedby. */
  id: string;
  card: StudyCard;
  cloze: ClozeResult;
  targetLanguage: SupportedLanguage;
  nativeLanguage: SupportedLanguage;
  /** Once revealed the blanks show the matched text (D-10). */
  revealed: boolean;
  /** The hint puts the first letter in the first blank cell (D-04). */
  hintUsed?: boolean;
};

/**
 * The prompt block of one card (STUDY-01): the meaning in the native language,
 * the part of speech only when the card has one, and the example sentence with
 * every occurrence of the word blanked (D-01). A card without a usable example
 * shows the meaning-only line instead (D-03). All text is React text, wraps
 * and is never truncated.
 */
export function ClozePrompt({
  id,
  card,
  cloze,
  targetLanguage,
  nativeLanguage,
  revealed,
  hintUsed = false,
}: ClozePromptProps) {
  const t = useTranslations("study");
  const analysisT = useTranslations("analysis");
  const meaningLeading = nativeLanguage === "zh" ? "leading-7" : "leading-6";
  const isChinese = targetLanguage === "zh";
  const sentenceLeading = isChinese ? "leading-[1.75]" : "leading-9";
  const cellWidth = isChinese ? "w-6" : "w-4";
  const firstBlank =
    cloze.kind === "cloze" ? cloze.segments.findIndex((segment) => segment.kind === "blank") : -1;

  return (
    <div id={id} className="flex min-w-0 flex-col gap-2">
      {card.meaning ? (
        <p
          lang={nativeLanguage}
          className={`min-w-0 break-words text-base font-semibold ${meaningLeading}`}
        >
          {card.meaning}
        </p>
      ) : null}
      {card.pos ? (
        <p className="text-sm text-muted-foreground">
          {analysisT(`posName.${card.pos as Pos}`)}
        </p>
      ) : null}
      {cloze.kind === "cloze" ? (
        <p lang={targetLanguage} className={`min-w-0 break-words text-2xl ${sentenceLeading}`}>
          {cloze.segments.map((segment, index) => {
            if (segment.kind === "text") {
              return <span key={index}>{segment.text}</span>;
            }

            if (revealed) {
              return (
                <span key={index} className="font-semibold">
                  {segment.text}
                </span>
              );
            }

            const words = segment.groups.length;
            const count = segment.groups.reduce((total, groupSize) => total + groupSize, 0);
            const name =
              words > 1
                ? t(isChinese ? "blank.charactersWords" : "blank.lettersWords", { words, count })
                : t(isChinese ? "blank.characters" : "blank.letters", { count });

            return (
              <span
                key={index}
                role="img"
                aria-label={name}
                className="inline-flex flex-wrap gap-x-4 gap-y-1 align-middle"
              >
                {segment.groups.map((groupSize, group) => (
                  <span key={group} className="inline-flex flex-wrap gap-1">
                    {Array.from({ length: groupSize }, (_, cell) => {
                      const showHint = hintUsed && index === firstBlank && group === 0 && cell === 0;

                      return (
                        <span
                          key={cell}
                          aria-hidden="true"
                          className={`inline-block h-6 ${cellWidth} border-b-2 border-foreground text-center text-base leading-5${showHint ? " font-semibold" : ""}`}
                        >
                          {showHint ? cloze.hintChar : null}
                        </span>
                      );
                    })}
                  </span>
                ))}
              </span>
            );
          })}
        </p>
      ) : (
        <p className="text-sm text-muted-foreground">{t("meaningOnly")}</p>
      )}
    </div>
  );
}

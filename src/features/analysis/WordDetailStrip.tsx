import { useTranslations } from "next-intl";
import { isName } from "./entryKinds";
import { levelDisplay } from "./levels";
import type { AnalysisEntry } from "./types";

export type ActiveWord = {
  /** The text as it appears in the passage. */
  word: string;
  entry: AnalysisEntry;
};

type WordDetailStripProps = {
  active: ActiveWord | null;
  /** Saved to the chosen collection this visit, or already in it (D-10). */
  state?: "saved" | "already" | null;
  /** The chosen collection's display name, used by the state hints. */
  collectionName?: string | null;
  /** False when the result carries no levels (G-05-12): the idle hint then never mentions a level. */
  levels?: boolean;
};

/**
 * One shared readout for the hovered, focused or last tapped passage word:
 * word, part of speech, level and meaning, then a hint when the word already
 * has a card in the chosen collection. Deliberately not a live region; the
 * same facts are in each word's accessible name. Model text is React text only.
 */
export function WordDetailStrip({
  active,
  state = null,
  collectionName = null,
  levels = true,
}: WordDetailStripProps) {
  const t = useTranslations("analysis");

  // A name reads "{word} - Name": no part of speech, level or meaning (G-05-1b).
  const text = active
    ? (isName(active.entry)
        ? [active.word, t("nameTag")]
        : [
            active.word,
            t(`posName.${active.entry.pos}`),
            active.entry.cefr === null
              ? null
              : t("cefrLabel", { level: levelDisplay(active.entry.cefr) }),
            active.entry.meaning,
          ]
      )
        .filter((part): part is string => Boolean(part))
        .join(" - ")
    : t(levels ? "stripHint" : "stripHintNoLevel");

  const hint =
    active && state !== null && collectionName !== null
      ? t(state === "saved" ? "savedHint" : "alreadyHint", { collection: collectionName })
      : null;

  return (
    <p className="min-h-10 break-words rounded-lg bg-muted px-4 py-2 text-sm text-foreground">
      {text}
      {hint ? <span className="block">{hint}</span> : null}
    </p>
  );
}

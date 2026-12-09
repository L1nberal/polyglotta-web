/**
 * The one place stored level values are interpreted and printed. A stored
 * `entries[].cefr` is self-describing: CEFR (A1..C2) or HSK 3.0 (hsk1..hsk6,
 * hsk7-9). Badge, label, underline and legend all choose from the stored value,
 * never from the learner's current target, so an old Chinese analysis stored
 * with CEFR values keeps reading as CEFR. Pure functions: no React, no catalog.
 */
import { CEFR_LEVELS, HSK_LEVELS } from "./types";
import type { Hsk, Level, SupportedLanguage } from "./types";

export type LevelScale = "cefr" | "hsk";
export type HskStage = "a" | "b" | "c";

/** The three official HSK 3.0 stages, mapped onto the CEFR colour bands a, b, c. */
export const HSK_STAGES: readonly { stage: HskStage; label: string }[] = [
  { stage: "a", label: "HSK 1–3" },
  { stage: "b", label: "HSK 4–6" },
  { stage: "c", label: "HSK 7–9" },
];

const HSK_SET: ReadonlySet<string> = new Set(HSK_LEVELS);

export function isHskLevel(value: string): value is Hsk {
  return HSK_SET.has(value);
}

export function levelScaleOf(level: string): LevelScale {
  return isHskLevel(level) ? "hsk" : "cefr";
}

/** The levels a card form offers for a target language. */
export function levelsForTarget(target: SupportedLanguage): readonly Level[] {
  return target === "zh" ? HSK_LEVELS : CEFR_LEVELS;
}

/**
 * The text printed for a stored level: CEFR as stored, "HSK n" for hsk1..hsk6,
 * "HSK 7–9" (en dash) for the advanced band, any other string unchanged.
 */
export function levelDisplay(level: string): string {
  if (!isHskLevel(level)) return level;
  return level === "hsk7-9" ? "HSK 7–9" : `HSK ${level.slice(3)}`;
}

/** True when any entry carries a level; false for a result scanned with word levels off (G-05-12). */
export function hasLevels(entries: readonly { cefr: string | null }[]): boolean {
  return entries.some((entry) => entry.cefr !== null);
}

/** "hsk" when any entry holds an HSK value, otherwise "cefr". A null level is never HSK. */
export function resultLevelScale(entries: readonly { cefr: string | null }[]): LevelScale {
  return entries.some((entry) => entry.cefr !== null && isHskLevel(entry.cefr)) ? "hsk" : "cefr";
}

export function hskStageOf(level: Hsk): HskStage {
  switch (level) {
    case "hsk1":
    case "hsk2":
    case "hsk3":
      return "a";
    case "hsk4":
    case "hsk5":
    case "hsk6":
      return "b";
    case "hsk7-9":
      return "c";
  }
}

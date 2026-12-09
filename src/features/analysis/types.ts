/**
 * Mirrors the POST /api/analysis contract fixed by plan 02-01. Offsets are
 * UTF-16 indices into `AnalysisResult.text`.
 */
export type SupportedLanguage = "vi" | "en" | "zh";

export const POS_ORDER = [
  "noun",
  "verb",
  "adjective",
  "adverb",
  "pronoun",
  "preposition",
  "conjunction",
  "determiner",
  "particle",
  "classifier",
  "interjection",
  "numeral",
  "other",
] as const;

export type Pos = (typeof POS_ORDER)[number];

export const CEFR_LEVELS = ["A1", "A2", "B1", "B2", "C1", "C2"] as const;

export type Cefr = (typeof CEFR_LEVELS)[number];

/** HSK 3.0 levels as stored: lowercase, ASCII hyphen, hsk7-9 is one advanced band. */
export const HSK_LEVELS = ["hsk1", "hsk2", "hsk3", "hsk4", "hsk5", "hsk6", "hsk7-9"] as const;

export type Hsk = (typeof HSK_LEVELS)[number];

/** A self-describing stored level value: CEFR or HSK 3.0. */
export type Level = Cefr | Hsk;

export type DetectedLanguage = SupportedLanguage | "other";

export type AnalysisEntry = {
  id: number;
  lemma: string;
  surface: string;
  pos: Pos;
  /**
   * A self-describing level value: HSK for Chinese scans from prompt version 2,
   * CEFR otherwise (and for every older stored row). Print it via levelDisplay.
   * Null when the server's word levels are off (G-05-12): a null level is never
   * shown and never coloured.
   */
  cefr: Level | null;
  stop: boolean;
  /**
   * A name of a specific person, place, organization or brand (G-05-1b). Absent
   * reads as false: rows cached before prompt version 2 have no such field.
   */
  proper?: boolean;
  meaning: string | null;
  phonetic: string | null;
  example: string | null;
};

export type Occurrence = {
  start: number;
  end: number;
  entryId: number;
};

export type AnalysisResult = {
  analysisId: string;
  text: string;
  targetLanguage: SupportedLanguage;
  nativeLanguage: SupportedLanguage;
  entries: AnalysisEntry[];
  occurrences: Occurrence[];
};

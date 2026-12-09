import type { AnalysisEntry } from "./types";

/**
 * The one place the name-versus-word rules and the word-count rule live.
 *
 * Precedence: a name wins over stop, so an entry flagged both proper and stop is
 * a name. An entry without a `proper` field reads as not a name. Names are never
 * counted as words (the panel count, the Words tab and the status line all go
 * through countWords).
 */

/** A name of a specific person, place, organization or brand. */
export function isName(entry: AnalysisEntry): boolean {
  return entry.proper === true;
}

/** A common (stop) word that is not a name. */
export function isCommonWord(entry: AnalysisEntry): boolean {
  return !isName(entry) && entry.stop;
}

/** A vocabulary word: neither a name nor a common word. */
export function isVocabularyWord(entry: AnalysisEntry): boolean {
  return !isName(entry) && !entry.stop;
}

/** The number of vocabulary words; names and common words are excluded. */
export function countWords(entries: readonly AnalysisEntry[]): number {
  return entries.filter(isVocabularyWord).length;
}

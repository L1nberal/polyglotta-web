import type { SupportedLanguage } from "@/features/analysis/types";
import type { Rating } from "./types";

/** How the typed answer compares with the card (D-05, D-06, D-10). */
export type Verdict = "correct" | "near" | "wrong" | "skipped";

export type AnswerCheck = {
  verdict: Verdict;
  /** Why a near-correct answer is near: accents only (D-06a) or a small typo (D-06). */
  nearReason: "typo" | "accents" | null;
  /** The accepted form the answer was graded against, as written on the card. */
  expected: string;
  /** Optimal-string-alignment distance to `expected` (code points, normalized forms). */
  distance: number;
};

/** One character of a diff row; `changed` marks a mismatched, extra or missed character. */
export type DiffCell = { char: string; changed: boolean };

export type DiffChange = {
  kind: "substitute" | "extra" | "missing";
  typed?: string;
  expected?: string;
};

export type DiffResult = {
  typed: DiffCell[];
  expected: DiffCell[];
  changes: DiffChange[];
};

function codePoints(text: string): string[] {
  return Array.from(text);
}

/**
 * The comparison form (D-05): NFC, typographic apostrophes folded to ', trimmed,
 * whitespace runs collapsed, lower-cased; Chinese drops every space (IME spaces).
 */
export function normalizeAnswer(text: string, language: SupportedLanguage): string {
  const folded = text
    .normalize("NFC")
    .replace(/[’‘ʼ]/gu, "'")
    .trim()
    .replace(/\s+/gu, " ")
    .toLowerCase();

  return language === "zh" ? folded.replace(/\s+/gu, "") : folded;
}

/**
 * Removes diacritics (D-06a): NFD minus combining marks, with đ / Đ mapped to
 * d / D because Unicode does not decompose them.
 */
export function stripMarks(text: string): string {
  return text
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .replace(/đ/gu, "d")
    .replace(/Đ/gu, "D")
    .normalize("NFC");
}

function distanceMatrix(a: string[], b: string[]): number[][] {
  const matrix: number[][] = Array.from({ length: a.length + 1 }, () =>
    new Array<number>(b.length + 1).fill(0),
  );

  for (let i = 0; i <= a.length; i += 1) {
    matrix[i]![0] = i;
  }

  for (let j = 0; j <= b.length; j += 1) {
    matrix[0]![j] = j;
  }

  for (let i = 1; i <= a.length; i += 1) {
    for (let j = 1; j <= b.length; j += 1) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      let best = Math.min(
        matrix[i - 1]![j]! + 1,
        matrix[i]![j - 1]! + 1,
        matrix[i - 1]![j - 1]! + cost,
      );

      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) {
        best = Math.min(best, matrix[i - 2]![j - 2]! + 1);
      }

      matrix[i]![j] = best;
    }
  }

  return matrix;
}

/**
 * Optimal string alignment distance: Levenshtein plus one adjacent
 * transposition, over code points so an Extension-B Hanzi counts once.
 */
export function osaDistance(a: string, b: string): number {
  const left = codePoints(a);
  const right = codePoints(b);

  return distanceMatrix(left, right)[left.length]![right.length]!;
}

/** Edits a near-correct answer may have, by the length of the expected answer (D-06). */
export function maxNearDistance(length: number, language: SupportedLanguage): number {
  if (language === "zh") {
    return length >= 4 ? 1 : 0;
  }

  if (length >= 9) {
    return 2;
  }

  return length >= 4 ? 1 : 0;
}

type Scored = AnswerCheck & { rank: number };

function score(typed: string, accepted: string, language: SupportedLanguage): Scored {
  const normalizedTyped = normalizeAnswer(typed, language);
  const normalizedExpected = normalizeAnswer(accepted, language);

  if (normalizedTyped === normalizedExpected) {
    return { verdict: "correct", nearReason: null, expected: accepted, distance: 0, rank: 0 };
  }

  const distance = osaDistance(normalizedTyped, normalizedExpected);

  // Pinyin or any other romanization is never accepted for Chinese (D-07): only
  // Latin and Vietnamese answers get the diacritic rule.
  if (language !== "zh" && stripMarks(normalizedTyped) === stripMarks(normalizedExpected)) {
    return { verdict: "near", nearReason: "accents", expected: accepted, distance, rank: 1 };
  }

  const length = codePoints(normalizedExpected.replace(/\s+/gu, "")).length;

  if (distance <= maxNearDistance(length, language)) {
    return { verdict: "near", nearReason: "typo", expected: accepted, distance, rank: 2 };
  }

  return { verdict: "wrong", nearReason: null, expected: accepted, distance, rank: 3 };
}

/**
 * Grades a typed answer against every accepted form (D-02) and keeps the
 * closest: correct, then accents-only, then the smaller typo distance, then
 * the smaller wrong distance; ties keep list order. Empty or whitespace-only
 * input is "skipped" (D-10).
 */
export function checkAnswer(
  typed: string,
  acceptedAnswers: string[],
  language: SupportedLanguage,
): AnswerCheck {
  const first = acceptedAnswers[0] ?? "";

  if (normalizeAnswer(typed, language) === "") {
    return {
      verdict: "skipped",
      nearReason: null,
      expected: first,
      distance: codePoints(normalizeAnswer(first, language)).length,
    };
  }

  let best: Scored | null = null;

  for (const accepted of acceptedAnswers) {
    const candidate = score(typed, accepted, language);

    if (
      best === null ||
      candidate.rank < best.rank ||
      (candidate.rank === best.rank && candidate.distance < best.distance)
    ) {
      best = candidate;
    }
  }

  if (best === null) {
    return { verdict: "wrong", nearReason: null, expected: first, distance: 0 };
  }

  const { verdict, nearReason, expected, distance } = best;

  return { verdict, nearReason, expected, distance };
}

/**
 * The rating pre-selected on reveal (D-09, D-04): wrong or empty is Again, near
 * is Hard, correct is Good and capped at Hard when the hint was used. Easy is
 * never pre-selected; the learner always confirms.
 */
export function preselectRating(verdict: Verdict, hintUsed: boolean): Rating {
  if (verdict === "wrong" || verdict === "skipped") {
    return 1;
  }

  if (verdict === "near") {
    return 2;
  }

  return hintUsed ? 2 : 3;
}

/** Display form for the diff rows: NFC, trimmed, single-spaced; Chinese without spaces. */
function displayForm(text: string, language: SupportedLanguage): string {
  const spaced = text.normalize("NFC").trim().replace(/\s+/gu, " ");

  return language === "zh" ? spaced.replace(/\s+/gu, "") : spaced;
}

function sameChar(a: string, b: string): boolean {
  return a === b || a.toLowerCase() === b.toLowerCase();
}

/**
 * Character-level differences between the learner's answer and the correct one
 * (D-06): a backtrace of the same alignment matrix, with case-insensitive
 * equality. An adjacent transposition is reported as two substitutions.
 */
export function diffAnswer(
  typed: string,
  expected: string,
  language: SupportedLanguage,
): DiffResult {
  const left = codePoints(displayForm(typed, language));
  const right = codePoints(displayForm(expected, language));
  const lower = (chars: string[]) => chars.map((char) => char.toLowerCase());
  const matrix = distanceMatrix(lower(left), lower(right));
  const typedCells: DiffCell[] = left.map((char) => ({ char, changed: false }));
  const expectedCells: DiffCell[] = right.map((char) => ({ char, changed: false }));
  const changes: DiffChange[] = [];

  let i = left.length;
  let j = right.length;

  while (i > 0 || j > 0) {
    const here = matrix[i]![j]!;

    if (i > 0 && j > 0 && sameChar(left[i - 1]!, right[j - 1]!) && matrix[i - 1]![j - 1]! === here) {
      i -= 1;
      j -= 1;
      continue;
    }

    if (
      i > 1 &&
      j > 1 &&
      sameChar(left[i - 1]!, right[j - 2]!) &&
      sameChar(left[i - 2]!, right[j - 1]!) &&
      matrix[i - 2]![j - 2]! + 1 === here
    ) {
      for (const [a, b] of [
        [i - 1, j - 1],
        [i - 2, j - 2],
      ] as const) {
        typedCells[a]!.changed = true;
        expectedCells[b]!.changed = true;
        changes.unshift({ kind: "substitute", typed: left[a]!, expected: right[b]! });
      }

      i -= 2;
      j -= 2;
      continue;
    }

    if (i > 0 && j > 0 && matrix[i - 1]![j - 1]! + 1 === here) {
      typedCells[i - 1]!.changed = true;
      expectedCells[j - 1]!.changed = true;
      changes.unshift({ kind: "substitute", typed: left[i - 1]!, expected: right[j - 1]! });
      i -= 1;
      j -= 1;
      continue;
    }

    if (i > 0 && matrix[i - 1]![j]! + 1 === here) {
      typedCells[i - 1]!.changed = true;
      changes.unshift({ kind: "extra", typed: left[i - 1]! });
      i -= 1;
      continue;
    }

    expectedCells[j - 1]!.changed = true;
    changes.unshift({ kind: "missing", expected: right[j - 1]! });
    j -= 1;
  }

  return { typed: typedCells, expected: expectedCells, changes };
}

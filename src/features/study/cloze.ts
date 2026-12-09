import type { SupportedLanguage } from "@/features/analysis/types";
import { isInflectedForm } from "@/features/study/inflection";

/** A piece of the example sentence: plain text, or the blanked form (D-01). */
export type ClozeSegment =
  | { kind: "text"; text: string }
  | {
      kind: "blank";
      /** The matched text as written in the example; shown once the card is revealed. */
      text: string;
      /** Code-point count of each whitespace-separated word of the match. */
      groups: number[];
    };

export type ClozeResult =
  | {
      kind: "cloze";
      segments: ClozeSegment[];
      /** The first matched text as written in the example. */
      answer: string;
      /** Unique NFC forms the learner may type (D-02): matches, display word, lemma. */
      acceptedAnswers: string[];
      /** First code point of the answer (D-04). */
      hintChar: string;
      /** Total blank cells of the first match. */
      letterCount: number;
      /** Words of the first match. */
      wordCount: number;
    }
  | {
      /** No example, or the example lacks the word: meaning and POS only (D-03). */
      kind: "meaning-only";
      acceptedAnswers: string[];
      hintChar: string;
    };

export type ClozeInput = {
  /** The display word. */
  word: string;
  lemma: string;
  /** The exact form found in the example when the card was saved, null for manual or legacy cards. */
  surface: string | null;
  example: string | null;
};

function escapeRegExp(text: string): string {
  return text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function unique(values: Array<string | null | undefined>): string[] {
  const seen = new Set<string>();

  for (const value of values) {
    const normalized = value?.normalize("NFC").trim();

    if (normalized) {
      seen.add(normalized);
    }
  }

  return [...seen];
}

function firstCodePoint(text: string): string {
  return Array.from(text)[0] ?? "";
}

/**
 * Finds every occurrence of `candidate` in `example`. Alphabetic targets
 * match case-insensitively between Unicode word boundaries and let any
 * whitespace stand for the candidate's spaces; Chinese is a plain substring
 * search because it has no word boundaries.
 */
function findMatches(
  candidate: string,
  example: string,
  targetLanguage: SupportedLanguage,
): Array<{ index: number; text: string }> {
  const pattern =
    targetLanguage === "zh"
      ? new RegExp(escapeRegExp(candidate), "gu")
      : new RegExp(
          `(?<![\\p{L}\\p{N}])${candidate.split(/\s+/u).map(escapeRegExp).join("\\s+")}(?![\\p{L}\\p{N}])`,
          "giu",
        );

  return [...example.matchAll(pattern)].map((match) => ({
    index: match.index ?? 0,
    text: match[0],
  }));
}

function toGroups(text: string): number[] {
  return text
    .split(/\s+/u)
    .filter((part) => part.length > 0)
    .map((part) => Array.from(part).length);
}

type Match ={ index: number; text: string };

/** Blanks the given non-overlapping matches (in reading order) of the example. */
function clozeFromMatches(
  input: ClozeInput,
  example: string,
  found: Match[],
): Extract<ClozeResult, { kind: "cloze" }> {
  const segments: ClozeSegment[] = [];
  const matchedTexts: string[] = [];
  let cursor = 0;

  for (const { index, text } of found) {
    if (index > cursor) {
      segments.push({ kind: "text", text: example.slice(cursor, index) });
    }

    segments.push({ kind: "blank", text, groups: toGroups(text) });
    matchedTexts.push(text);
    cursor = index + text.length;
  }

  if (cursor < example.length) {
    segments.push({ kind: "text", text: example.slice(cursor) });
  }

  const answer = matchedTexts[0]!;
  const groups = toGroups(answer);

  return {
    kind: "cloze",
    segments,
    answer,
    acceptedAnswers: unique([...matchedTexts, input.word, input.lemma]),
    hintChar: firstCodePoint(answer),
    letterCount: groups.reduce((total, count) => total + count, 0),
    wordCount: groups.length,
  };
}

// Built once through the constructor (target ES2017 has no regex-literal \p{...}):
// a word is letters, marks and numbers, joined by internal apostrophes or hyphens.
const WORD_PATTERN = new RegExp("[\\p{L}\\p{M}\\p{N}]+(?:['’-][\\p{L}\\p{M}\\p{N}]+)*", "gu");
const WHITESPACE_ONLY = /^\s+$/u;

type Token = { index: number; end: number; text: string };

function tokenize(example: string): Token[] {
  return [...example.matchAll(WORD_PATTERN)].map((match) => {
    const index = match.index ?? 0;

    return { index, end: index + match[0].length, text: match[0] };
  });
}

/**
 * Every span of the example that is the base (display word or lemma) in a
 * regular English inflected form: as many consecutive words as the base has,
 * separated by whitespace only, each equal to the base word ignoring case or
 * an inflection of it, at least one of them inflected (D-08).
 */
function findInflectedSpans(base: string, example: string, tokens: Token[]): Match[] {
  const baseWords = base.split(/\s+/u).filter((part) => part.length > 0);
  const count = baseWords.length;
  const spans: Match[] = [];

  if (count === 0) {
    return spans;
  }

  for (let start = 0; start + count <= tokens.length; start++) {
    let inflected = false;
    let matches = true;

    for (let offset = 0; offset < count && matches; offset++) {
      const token = tokens[start + offset]!;
      const baseWord = baseWords[offset]!;

      if (offset > 0) {
        const gap = example.slice(tokens[start + offset - 1]!.end, token.index);

        if (!WHITESPACE_ONLY.test(gap)) {
          matches = false;
          break;
        }
      }

      if (token.text.toLowerCase() === baseWord.toLowerCase()) {
        continue;
      }

      if (isInflectedForm(token.text, baseWord)) {
        inflected = true;
      } else {
        matches = false;
      }
    }

    if (matches && inflected) {
      const first = tokens[start]!;
      const last = tokens[start + count - 1]!;

      spans.push({ index: first.index, text: example.slice(first.index, last.end) });
    }
  }

  return spans;
}

/**
 * English fallback when no exact candidate occurs: blank the inflected form of
 * the display word or lemma met in the example (a pure function of the card).
 */
function inflectedFallback(input: ClozeInput, example: string): Match[] {
  const bases = unique([input.word, input.lemma]);
  const tokens = tokenize(example);
  const spans = bases.flatMap((base) => findInflectedSpans(base, example, tokens));

  spans.sort((a, b) => a.index - b.index || b.text.length - a.text.length);

  const kept: Match[] = [];
  let cursor = 0;

  for (const span of spans) {
    if (span.index >= cursor) {
      kept.push(span);
      cursor = span.index + span.text.length;
    }
  }

  return kept;
}

/**
 * Builds the cloze prompt of one card (D-01..D-03): the first of surface,
 * display word and lemma that occurs in the example is blanked at EVERY
 * occurrence (a visible second occurrence would leak the answer). With none of
 * them present, English falls back to the inflected form of the display word
 * or lemma met in the example. Returns segments rather than HTML so React
 * renders them as text only. Pure: no AI call is involved anywhere (D-03).
 */
export function buildCloze(input: ClozeInput, targetLanguage: SupportedLanguage): ClozeResult {
  const example = input.example?.normalize("NFC") ?? null;
  const candidates = unique([input.surface, input.word, input.lemma]);

  if (example) {
    for (const candidate of candidates) {
      const found = findMatches(candidate, example, targetLanguage);

      if (found.length > 0) {
        return clozeFromMatches(input, example, found);
      }
    }

    if (targetLanguage === "en") {
      const spans = inflectedFallback(input, example);

      if (spans.length > 0) {
        return clozeFromMatches(input, example, spans);
      }
    }
  }

  return {
    kind: "meaning-only",
    acceptedAnswers: unique([input.word, input.lemma, input.surface]),
    hintChar: firstCodePoint(input.word.normalize("NFC").trim() || input.lemma.normalize("NFC")),
  };
}

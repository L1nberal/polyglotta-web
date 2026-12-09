import type { Locale } from "@/i18n/routing";

/**
 * Static content for the landing hero demo (PUB-01, D-01, D-09). It is locale
 * data, never fetched: the demo must not call the API or the AI provider.
 * The passage is in the language the visitor is NOT reading the page in, so
 * the demo shows the product doing something useful.
 */
export type DemoContent = {
  passageLang: "en" | "zh";
  passage: string;
  /** The three highlighted words, in order of appearance in the passage. */
  words: [string, string, string];
  /** The highlighted word that is selected and shown as a flashcard. */
  selected: string;
  card: {
    word: string;
    phonetic: string;
    /** Part of speech, in the page language. */
    pos: string;
    /** Meaning, in the page language. */
    meaning: string;
    example: string;
    exampleLang: "en" | "zh";
  };
};

const ENGLISH_PASSAGE = "Every morning I drink a cup of coffee, then take a walk in the park.";
const ENGLISH_WORDS: DemoContent["words"] = ["coffee", "walk", "park"];
const ENGLISH_EXAMPLE = "…then take a walk in the park.";

export const DEMO_CONTENT: Record<Locale, DemoContent> = {
  en: {
    passageLang: "zh",
    passage: "我每天早上喝一杯咖啡，然后去公园散步。",
    words: ["咖啡", "公园", "散步"],
    selected: "散步",
    card: {
      word: "散步",
      phonetic: "sànbù",
      pos: "verb",
      meaning: "to take a walk",
      example: "然后去公园散步。",
      exampleLang: "zh",
    },
  },
  vi: {
    passageLang: "en",
    passage: ENGLISH_PASSAGE,
    words: ENGLISH_WORDS,
    selected: "walk",
    card: {
      word: "walk",
      phonetic: "/wɔːk/",
      pos: "động từ",
      meaning: "đi dạo",
      example: ENGLISH_EXAMPLE,
      exampleLang: "en",
    },
  },
  zh: {
    passageLang: "en",
    passage: ENGLISH_PASSAGE,
    words: ENGLISH_WORDS,
    selected: "walk",
    card: {
      word: "walk",
      phonetic: "/wɔːk/",
      pos: "动词",
      meaning: "散步",
      example: ENGLISH_EXAMPLE,
      exampleLang: "en",
    },
  },
};

export type PassageSegment = { text: string; word: boolean };

/**
 * Splits the passage into plain and highlighted segments by scanning for each
 * word in order of appearance. Joining every segment's text gives the passage.
 */
export function splitPassage(passage: string, words: readonly string[]): PassageSegment[] {
  const segments: PassageSegment[] = [];
  let cursor = 0;

  for (const word of words) {
    const index = passage.indexOf(word, cursor);
    if (index === -1) continue;
    if (index > cursor) segments.push({ text: passage.slice(cursor, index), word: false });
    segments.push({ text: word, word: true });
    cursor = index + word.length;
  }

  if (cursor < passage.length) segments.push({ text: passage.slice(cursor), word: false });
  return segments;
}

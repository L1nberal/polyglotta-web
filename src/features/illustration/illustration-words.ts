import type { BlobTint } from "./Blob";

/** A decorative sample word for illustrations. Typed data, not translated UI copy (D-04). */
export type IllustrationWord = {
  readonly text: string;
  readonly lang: "vi" | "en" | "zh";
  readonly tint: BlobTint;
};

/** Language tints: vi = sun, en = teal, zh = violet; "word" is the neutral coral one. */
export const ILLUSTRATION_WORDS: readonly IllustrationWord[] = [
  { text: "xin chào", lang: "vi", tint: "sun" },
  { text: "hello", lang: "en", tint: "teal" },
  { text: "你好", lang: "zh", tint: "violet" },
  { text: "word", lang: "en", tint: "coral" },
  { text: "từ", lang: "vi", tint: "sun" },
  { text: "词", lang: "zh", tint: "violet" },
];

/**
 * The marquee strip's sample words (D-37 M1, UI-SPEC G-06-3.4): Polyglot's own words in the
 * three languages, in this order. Typed decoration, not translated UI copy (D-04).
 */
export const MARQUEE_WORDS: readonly { text: string; lang: "vi" | "en" | "zh" }[] = [
  { text: "xin chào", lang: "vi" },
  { text: "hello", lang: "en" },
  { text: "你好", lang: "zh" },
  { text: "ghi nhớ", lang: "vi" },
  { text: "remember", lang: "en" },
  { text: "记住", lang: "zh" },
  { text: "ngữ cảnh", lang: "vi" },
  { text: "context", lang: "en" },
  { text: "语境", lang: "zh" },
  { text: "từ vựng", lang: "vi" },
  { text: "vocabulary", lang: "en" },
  { text: "词汇", lang: "zh" },
];

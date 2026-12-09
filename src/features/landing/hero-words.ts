/**
 * Hero title split and the hero entrance handshake (D-22, D-31, D-37). Pure and
 * server-safe: no React, no GSAP, and nothing touches document or window at import
 * time. The server renders each word segment as its own span and, for English and
 * Chinese, each code point inside it as its own span, so the letter bounce
 * (HeroWordsMotion) never has to split or rewrap text after paint. Vietnamese is
 * bounced by whole words so stacked diacritics and kerning are never split.
 * Concatenating every segment's text gives back the catalog title exactly.
 *
 * The handshake keeps the hero's animated node count under budget: HeroWordsMotion
 * marks the h1 `data-entrance="done"` and dispatches HERO_ENTRANCE_EVENT when its
 * bounce completes or is skipped; the demo loop (and later the marquee and mascot)
 * wait for that through whenHeroEntranceDone, with a fallback timeout.
 */

export type HeroSegment = { text: string; word: boolean };

/** The bounce is skipped when its module starts later than this after navigation (ms). */
export const HERO_HOP_LATE_MS = 4000;

/** Window event dispatched once when the headline entrance completes or is skipped. */
export const HERO_ENTRANCE_EVENT = "polyglot:hero-entrance-done";

/** Motion waiting for the entrance starts anyway this long after it mounts (ms). */
export const HERO_ENTRANCE_FALLBACK_MS = 3000;

/** Window event the hero demo dispatches at its Saved beat (detail "saved"). */
export const DEMO_BEAT_EVENT = "polyglot:demo-beat";

const WHITESPACE_RUN = /(\s+)/;

/** en and vi: words are separated by whitespace; every whitespace run is kept as text. */
function splitOnWhitespace(title: string): HeroSegment[] {
  return title
    .split(WHITESPACE_RUN)
    .filter((part) => part.length > 0)
    .map((part) => ({ text: part, word: !/^\s+$/.test(part) }));
}

/** zh: dictionary word segmentation; punctuation joins the previous word. */
function splitChinese(title: string): HeroSegment[] {
  const segmenter = new Intl.Segmenter("zh", { granularity: "word" });
  const segments: HeroSegment[] = [];
  for (const part of segmenter.segment(title)) {
    if (/^\s+$/.test(part.segment)) {
      segments.push({ text: part.segment, word: false });
      continue;
    }
    const previous = segments[segments.length - 1];
    if (!part.isWordLike && previous?.word) {
      previous.text += part.segment;
    } else {
      segments.push({ text: part.segment, word: true });
    }
  }
  return segments;
}

export function splitHeroTitle(title: string, locale: string): HeroSegment[] {
  return locale === "zh" ? splitChinese(title) : splitOnWhitespace(title);
}

/**
 * The units of motion inside one word: the whole word for Vietnamese, otherwise one
 * unit per code point. If any grapheme of the word spans more than one code point
 * (a combining mark, an emoji sequence), the word stays whole so no cluster is split.
 */
export function splitHeroUnits(word: string, locale: string): string[] {
  if (locale === "vi") return [word];
  const graphemes = new Intl.Segmenter("und", { granularity: "grapheme" });
  for (const part of graphemes.segment(word)) {
    if (Array.from(part.segment).length > 1) return [word];
  }
  return Array.from(word);
}

/**
 * Calls `start` once, at the first of: an h1 already marked `data-entrance="done"`,
 * HERO_ENTRANCE_EVENT on window, or `fallbackMs` after this call. Returns a cleanup
 * that removes the listener and clears the timer. Touches document and window only
 * when called, so the module stays importable on the server.
 */
export function whenHeroEntranceDone(
  start: () => void,
  fallbackMs: number = HERO_ENTRANCE_FALLBACK_MS,
): () => void {
  if (document.querySelector('h1[data-entrance="done"]')) {
    start();
    return () => {};
  }

  let timer: ReturnType<typeof setTimeout> | undefined;
  const stop = () => {
    window.removeEventListener(HERO_ENTRANCE_EVENT, fire);
    if (timer !== undefined) clearTimeout(timer);
    timer = undefined;
  };
  function fire() {
    stop();
    start();
  }

  window.addEventListener(HERO_ENTRANCE_EVENT, fire);
  timer = setTimeout(fire, fallbackMs);
  return stop;
}

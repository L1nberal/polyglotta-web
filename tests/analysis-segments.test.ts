import { describe, expect, it } from "vitest";
import { buildSegments, type Segment } from "@/features/analysis/segments";
import type { Occurrence } from "@/features/analysis/types";

const join = (segments: Segment[]) => segments.map((segment) => segment.text).join("");

/** Occurrences for the given surfaces, searched in reading order. */
function occurrencesFor(text: string, surfaces: string[]): Occurrence[] {
  let cursor = 0;

  return surfaces.map((surface, entryId) => {
    const start = text.indexOf(surface, cursor);
    cursor = start + surface.length;
    return { start, end: cursor, entryId };
  });
}

describe("buildSegments (SCAN-04)", () => {
  const english = "The farmers produce fresh food.\nThe produce is sold.";
  // NFC Vietnamese: precomposed diacritics.
  const vietnamese = "Hôm nay trời đẹp, chúng tôi đi học.";
  const chinese = "我们学习汉语。";

  it.each([
    ["English", english, ["farmers", "produce", "fresh", "produce", "sold"]],
    ["Vietnamese", vietnamese, ["trời", "đẹp", "học"]],
    ["Chinese", chinese, ["我们", "学习", "汉语"]],
  ])("joining every segment reproduces the %s passage exactly", (_name, text, surfaces) => {
    const segments = buildSegments(text, occurrencesFor(text, surfaces));

    expect(join(segments)).toBe(text);
    expect(segments.filter((segment) => segment.kind === "word")).toHaveLength(surfaces.length);
  });

  it("returns a single text segment holding the whole passage for zero occurrences", () => {
    expect(buildSegments(english, [])).toEqual([{ kind: "text", text: english }]);
  });

  it("keeps touching Chinese words separate with no empty text segment between them", () => {
    const text = "我们学习";
    const segments = buildSegments(text, [
      { start: 0, end: 2, entryId: 0 },
      { start: 2, end: 4, entryId: 1 },
    ]);

    expect(segments).toEqual([
      { kind: "word", text: "我们", entryId: 0, start: 0 },
      { kind: "word", text: "学习", entryId: 1, start: 2 },
    ]);
  });

  it("gives every word segment the slice, entry id and start of its occurrence", () => {
    const occurrences = occurrencesFor(english, ["farmers", "fresh", "sold"]);
    const words = buildSegments(english, occurrences).filter(
      (segment): segment is Extract<Segment, { kind: "word" }> => segment.kind === "word",
    );

    expect(words).toHaveLength(3);
    words.forEach((word, index) => {
      const { start, end, entryId } = occurrences[index]!;

      expect(word.text).toBe(english.slice(start, end));
      expect(word.entryId).toBe(entryId);
      expect(word.start).toBe(start);
    });
  });

  it("never emits an empty text segment", () => {
    const segments = buildSegments(chinese, occurrencesFor(chinese, ["我们", "学习", "汉语"]));

    expect(segments.filter((segment) => segment.kind === "text" && segment.text === "")).toEqual([]);
  });

  it("skips an occurrence with a negative start or an end beyond the text, keeping the rest", () => {
    const text = "alpha beta gamma";
    const segments = buildSegments(text, [
      { start: -2, end: 3, entryId: 0 },
      { start: 6, end: 10, entryId: 1 },
      { start: 11, end: 99, entryId: 2 },
    ]);

    expect(join(segments)).toBe(text);
    expect(segments.filter((segment) => segment.kind === "word")).toEqual([
      { kind: "word", text: "beta", entryId: 1, start: 6 },
    ]);
  });

  it("skips an occurrence that overlaps an earlier one so no character appears twice", () => {
    const text = "alpha beta gamma";
    const segments = buildSegments(text, [
      { start: 0, end: 5, entryId: 0 },
      { start: 3, end: 8, entryId: 1 },
      { start: 11, end: 16, entryId: 2 },
    ]);

    expect(join(segments)).toBe(text);
    expect(segments.filter((segment) => segment.kind === "word")).toEqual([
      { kind: "word", text: "alpha", entryId: 0, start: 0 },
      { kind: "word", text: "gamma", entryId: 2, start: 11 },
    ]);
  });
});

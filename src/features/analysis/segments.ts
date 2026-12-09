import type { Occurrence } from "./types";

export type TextSegment = { kind: "text"; text: string };
export type WordSegment = { kind: "word"; text: string; entryId: number; start: number };
export type Segment = TextSegment | WordSegment;

/**
 * Splits the passage into plain-text and recognized-word segments, in order,
 * so that joining every segment's text reproduces `text` exactly.
 *
 * Pure: no React, no DOM. The API contract promises sorted, non-overlapping,
 * in-range occurrences; this is the defensive side of it. An occurrence that
 * is out of range, empty, or starts before the cursor (overlap) is dropped
 * silently, so a malformed one never breaks or duplicates the passage.
 */
export function buildSegments(text: string, occurrences: Occurrence[]): Segment[] {
  const segments: Segment[] = [];
  let cursor = 0;

  for (const { start, end, entryId } of occurrences) {
    const inRange = start >= 0 && end <= text.length && end > start;

    if (!inRange || start < cursor) continue;

    if (start > cursor) {
      segments.push({ kind: "text", text: text.slice(cursor, start) });
    }

    segments.push({ kind: "word", text: text.slice(start, end), entryId, start });
    cursor = end;
  }

  if (cursor < text.length) {
    segments.push({ kind: "text", text: text.slice(cursor) });
  }

  return segments;
}

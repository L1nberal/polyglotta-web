import type { AnalysisEntry, AnalysisResult } from "./types";

/** The same key the server merges entries on: lemma, part of speech and sense (its meaning). */
function senseKey(entry: Pick<AnalysisEntry, "lemma" | "pos" | "meaning">): string {
  return `${entry.lemma.trim().toLowerCase()}\u0000${entry.pos}\u0000${(entry.meaning ?? "").trim().toLowerCase()}`;
}

/**
 * Old entry id → new entry id across two versions of one analysis. A
 * continued scan renumbers entries in first-occurrence order when it adds
 * words, so ids alone do not survive it; an entry is followed by its lemma,
 * part of speech and meaning. Entries that are gone have no key.
 */
export function entryIdMap(previous: AnalysisResult, next: AnalysisResult): Map<number, number> {
  const nextIdByKey = new Map<string, number>();

  for (const entry of next.entries) {
    const key = senseKey(entry);

    if (!nextIdByKey.has(key)) nextIdByKey.set(key, entry.id);
  }

  const map = new Map<number, number>();

  for (const entry of previous.entries) {
    const id = nextIdByKey.get(senseKey(entry));

    if (id !== undefined) map.set(entry.id, id);
  }

  return map;
}

/** The ids moved through `map`; an id the map has no entry for is dropped. */
export function remapIds(ids: ReadonlySet<number>, map: ReadonlyMap<number, number>): Set<number> {
  const next = new Set<number>();

  for (const id of ids) {
    const moved = map.get(id);

    if (moved !== undefined) next.add(moved);
  }

  return next;
}

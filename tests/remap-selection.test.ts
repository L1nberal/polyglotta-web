import { describe, expect, it } from "vitest";
import { entryIdMap, remapIds } from "@/features/analysis/remapSelection";
import { initialSelection, selectionReducer } from "@/features/analysis/selectionReducer";
import type { AnalysisEntry, AnalysisResult } from "@/features/analysis/types";

function entry(id: number, lemma: string, pos: AnalysisEntry["pos"] = "noun"): AnalysisEntry {
  return { id, lemma, surface: lemma, pos, cefr: "A1", stop: false, meaning: null, phonetic: null, example: null };
}

function result(entries: AnalysisEntry[]): AnalysisResult {
  return {
    analysisId: "a".repeat(64),
    text: "",
    targetLanguage: "en",
    nativeLanguage: "vi",
    entries,
    occurrences: [],
  } as AnalysisResult;
}

describe("entryIdMap", () => {
  it("maps each old id to the id of the entry with the same lemma and pos", () => {
    const previous = result([entry(0, "cat"), entry(1, "dog")]);
    const next = result([entry(0, "a", "determiner"), entry(1, "Cat"), entry(2, "dog")]);

    expect([...entryIdMap(previous, next)]).toEqual([
      [0, 1],
      [1, 2],
    ]);
  });

  it("leaves out an entry that is gone or whose pos changed", () => {
    const previous = result([entry(0, "cat"), entry(1, "run", "verb")]);
    const next = result([entry(0, "cat"), entry(1, "run", "noun")]);

    expect([...entryIdMap(previous, next)]).toEqual([[0, 0]]);
  });
});

describe("remapIds", () => {
  it("moves ids through the map and drops the ones it has no entry for", () => {
    const map = new Map([
      [0, 1],
      [1, 2],
    ]);

    expect([...remapIds(new Set([0, 1, 5]), map)].sort()).toEqual([1, 2]);
  });
});

describe("selectionReducer remap", () => {
  it("moves the selection to the new ids", () => {
    const selected = selectionReducer(selectionReducer(initialSelection, { type: "toggle", entryId: 1 }), {
      type: "remap",
      map: new Map([[1, 2]]),
    });

    expect([...selected]).toEqual([2]);
  });
});

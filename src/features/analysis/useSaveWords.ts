"use client";

import { useCallback, useRef, useState } from "react";
import { saveWords } from "./analysis-api";
import { remapIds } from "./remapSelection";

/** `extra` counts saved words that already had a card in the collection (D-10: they became extra cards). */
export type SaveOutcome = { saved: number; extra: number; collectionId: string };

/** `code` is null when nothing was sent (a save in flight, nothing selected, a stale result). */
export type SaveResult = { ok: true } | { ok: false; code: string | null };

export type SaveWordsState = {
  pending: boolean;
  /** Entry ids stored by saves in this result, per collection. */
  savedByCollection: ReadonlyMap<string, ReadonlySet<number>>;
  /** The last successful save, until the selection or the collection changes. */
  lastOutcome: SaveOutcome | null;
  errorCode: string | null;
};

const INITIAL: SaveWordsState = {
  pending: false,
  savedByCollection: new Map(),
  lastOutcome: null,
  errorCode: null,
};

/**
 * Save state for the result view. Owns the request lifecycle only; the
 * selection stays with the workspace, which clears it when `save` reports
 * success. A failed save changes nothing but `errorCode`.
 */
export function useSaveWords() {
  const [state, setState] = useState<SaveWordsState>(INITIAL);
  // Mirrors `pending` so a double click in the same tick sends one request.
  const pendingRef = useRef(false);
  // Bumped by reset so a response for a result the learner left is dropped.
  const generationRef = useRef(0);

  /**
   * Saves into exactly `collectionId`; the failure code is returned so callers never read stale
   * state. `knownIds` are the entry ids already present or saved in that collection, to count
   * the extra cards this save creates. `entryCount` is the number of entries in the result the
   * learner picked from, so the server can refuse a save against a result that changed since.
   */
  const save = useCallback(
    async (
      collectionId: string,
      analysisId: string,
      selected: ReadonlySet<number>,
      knownIds: ReadonlySet<number>,
      entryCount: number,
    ): Promise<SaveResult> => {
      if (pendingRef.current || selected.size === 0) return { ok: false, code: null };

      const entryIds = [...selected].sort((a, b) => a - b);
      const generation = generationRef.current;

      pendingRef.current = true;
      setState((current) => ({ ...current, pending: true, errorCode: null, lastOutcome: null }));

      const outcome = await saveWords(collectionId, analysisId, entryIds, entryCount);

      if (generation !== generationRef.current) return { ok: false, code: null };

      pendingRef.current = false;

      if (!outcome.ok) {
        setState((current) => ({ ...current, pending: false, errorCode: outcome.code }));
        return { ok: false, code: outcome.code };
      }

      setState((current) => {
        const savedByCollection = new Map(current.savedByCollection);
        savedByCollection.set(
          collectionId,
          new Set([...(current.savedByCollection.get(collectionId) ?? []), ...outcome.saved]),
        );

        return {
          pending: false,
          savedByCollection,
          lastOutcome: {
            saved: outcome.saved.length,
            extra: outcome.saved.filter((id) => knownIds.has(id)).length,
            collectionId,
          },
          errorCode: null,
        };
      });

      return { ok: true };
    },
    [],
  );

  /** Hides the last outcome or error; called when the selection or the collection changes. */
  const dismiss = useCallback(() => {
    setState((current) =>
      current.lastOutcome === null && current.errorCode === null
        ? current
        : { ...current, lastOutcome: null, errorCode: null },
    );
  }, []);

  /** A continued scan renumbered the entries: follow each saved entry to its new id. */
  const remap = useCallback((map: ReadonlyMap<number, number>) => {
    setState((current) => {
      if (current.savedByCollection.size === 0) return current;

      const savedByCollection = new Map<string, ReadonlySet<number>>();

      for (const [collectionId, ids] of current.savedByCollection) {
        savedByCollection.set(collectionId, remapIds(ids, map));
      }

      return { ...current, savedByCollection };
    });
  }, []);

  /** Back to the initial state, for a new scan. */
  const reset = useCallback(() => {
    generationRef.current += 1;
    pendingRef.current = false;
    setState(INITIAL);
  }, []);

  return { ...state, save, dismiss, remap, reset };
}

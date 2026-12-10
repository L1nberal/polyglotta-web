"use client";

import { useEffect, useRef, useState } from "react";
import { fetchPresentIds } from "./analysis-api";

const NO_IDS: ReadonlySet<number> = new Set();

type Lookup = { collectionId: string; analysisId: string; ids: ReadonlySet<number> };

/**
 * The entry ids of `analysisId` that already have a card in `collectionId` (D-10).
 * Marks belong to one (collection, analysis) pair: the set is empty the moment
 * either changes, only the latest request may fill it, and a failed lookup leaves
 * it empty with no error state (marks are advisory).
 */
export function usePresentIds(
  collectionId: string | null,
  analysisId: string | null,
  /** Changes when the same analysis gains entries (a continued scan); asks again then. */
  entryCount = 0,
): ReadonlySet<number> {
  const [lookup, setLookup] = useState<Lookup | null>(null);
  // Bumped on every change of either argument so a late answer is dropped.
  const requestRef = useRef(0);

  useEffect(() => {
    const token = ++requestRef.current;

    if (collectionId === null || analysisId === null) return;

    void fetchPresentIds(collectionId, analysisId).then((outcome) => {
      if (token !== requestRef.current || !outcome.ok) return;

      setLookup({ collectionId, analysisId, ids: new Set(outcome.entryIds) });
    });

    return () => {
      // Invalidate on unmount too, not only on the next change.
      requestRef.current += 1;
    };
  }, [collectionId, analysisId, entryCount]);

  // Derived, not reset in an effect: a stale pair never renders as marks, even for one frame.
  return lookup && lookup.collectionId === collectionId && lookup.analysisId === analysisId
    ? lookup.ids
    : NO_IDS;
}

import type { AnalysisResult, DetectedLanguage } from "./types";

export const API_URL = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:4000";

/** Just above the API's own 90s model limit so the server answers first. */
const REQUEST_TIMEOUT_MS = 100_000;

/** A save is one indexed insert; a stuck request must not lock the selection. */
const SAVE_TIMEOUT_MS = 15_000;

/** The lookup is advisory; a slow one must never hold anything up. */
const PRESENT_TIMEOUT_MS = 15_000;

export type PostAnalysisOutcome =
  /** `complete` is false when the server stopped part-way; the same request continues the scan. */
  | { ok: true; result: AnalysisResult; complete: boolean }
  | { ok: false; code: string; detected?: DetectedLanguage };

/**
 * POSTs the passage to the analysis API. The body carries only `text`: both
 * languages are owned by the server profile (T-02-16). Never throws; every
 * failure is returned as a stable code for the caller to localize.
 */
export async function postAnalysis(text: string): Promise<PostAnalysisOutcome> {
  try {
    const response = await fetch(`${API_URL}/api/analysis`, {
      method: "POST",
      credentials: "include",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ text }),
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    });

    const body = (await response.json().catch(() => null)) as {
      result?: AnalysisResult;
      complete?: boolean;
      error?: string;
      detected?: DetectedLanguage;
    } | null;

    if (response.ok && body?.result) {
      return { ok: true, result: body.result, complete: body.complete !== false };
    }

    return {
      ok: false,
      code: body?.error ?? "INTERNAL_ERROR",
      ...(body?.detected ? { detected: body.detected } : {}),
    };
  } catch (error) {
    if (error instanceof DOMException && error.name === "TimeoutError") {
      return { ok: false, code: "ANALYSIS_AI_UNAVAILABLE" };
    }

    return { ok: false, code: "NETWORK_ERROR" };
  }
}

export type PresentIdsOutcome = { ok: true; entryIds: number[] } | { ok: false };

/**
 * GETs which entries of one analysis already have a card in a collection (D-10).
 * Advisory only: ownership is enforced by the API and any failure is returned as
 * `{ ok: false }` for the caller to ignore. Never throws.
 */
export async function fetchPresentIds(
  collectionId: string,
  analysisId: string,
): Promise<PresentIdsOutcome> {
  try {
    const response = await fetch(
      `${API_URL}/api/collections/${encodeURIComponent(collectionId)}/present?analysisId=${encodeURIComponent(analysisId)}`,
      {
        credentials: "include",
        signal: AbortSignal.timeout(PRESENT_TIMEOUT_MS),
      },
    );

    const body = (await response.json().catch(() => null)) as {
      ok?: boolean;
      entryIds?: unknown;
    } | null;

    if (
      response.ok &&
      body?.ok === true &&
      Array.isArray(body.entryIds) &&
      body.entryIds.every((id) => typeof id === "number")
    ) {
      return { ok: true, entryIds: body.entryIds as number[] };
    }

    return { ok: false };
  } catch {
    return { ok: false };
  }
}

export type SaveWordsOutcome ={ ok: true; saved: number[] } | { ok: false; code: string };

/**
 * POSTs the picked entry ids into one collection. The body carries only
 * `analysisId` and `entryIds`: card content is resolved from the server-side
 * cached analysis, never from the browser (T-02-28), and the collection is
 * owned by the session user on the server (the id only selects among them).
 * Never throws; every failure is returned as a stable code for the caller to
 * localize.
 */
export async function saveWords(
  collectionId: string,
  analysisId: string,
  entryIds: number[],
  /** Entries in the result the ids were picked from; the server refuses a save against a changed result. */
  entryCount: number,
): Promise<SaveWordsOutcome> {
  try {
    const response = await fetch(
      `${API_URL}/api/collections/${encodeURIComponent(collectionId)}/cards/from-analysis`,
      {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ analysisId, entryIds, entryCount }),
        signal: AbortSignal.timeout(SAVE_TIMEOUT_MS),
      },
    );

    const body = (await response.json().catch(() => null)) as {
      ok?: boolean;
      saved?: number[];
      error?: string;
    } | null;

    if (response.ok && body?.ok === true && Array.isArray(body.saved)) {
      return { ok: true, saved: body.saved };
    }

    return { ok: false, code: body?.error ?? "INTERNAL_ERROR" };
  } catch {
    return { ok: false, code: "NETWORK_ERROR" };
  }
}

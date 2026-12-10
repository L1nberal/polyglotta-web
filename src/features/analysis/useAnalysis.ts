"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { postAnalysis } from "./analysis-api";
import type { PostAnalysisOutcome } from "./analysis-api";
import type { AnalysisResult, DetectedLanguage, SupportedLanguage } from "./types";

export type AnalysisStatus = "idle" | "scanning" | "result" | "error";

/** Passage bounds in code points, mirroring the server (SCAN-02, SCAN-03). */
export const MIN_PASSAGE_CODE_POINTS = 20;
export const MAX_PASSAGE_CODE_POINTS = 1000;
/** Chinese passages stop at 500 code points: about what free models describe in one request. */
export const MAX_ZH_PASSAGE_CODE_POINTS = 500;

/** Longest passage, in code points, a scan accepts for this target language. */
export function maxPassageCodePoints(target: SupportedLanguage): number {
  return target === "zh" ? MAX_ZH_PASSAGE_CODE_POINTS : MAX_PASSAGE_CODE_POINTS;
}

/** After this long the status line switches to the slow-request copy (D-10). */
const SLOW_AFTER_MS = 8_000;


export type AnalysisState = {
  status: AnalysisStatus;
  text: string;
  result: AnalysisResult | null;
  errorCode: string | null;
  detected: DetectedLanguage | null;
  /** True once a scan has run longer than SLOW_AFTER_MS. */
  slow: boolean;
  /** Increments on every failed scan so the input can re-focus on each one. */
  failureCount: number;
  /** True when the shown result stopped part-way and can be continued. */
  incomplete: boolean;
  /** True while the shown result is being continued (it stays on screen meanwhile). */
  continuing: boolean;
};

const INITIAL: AnalysisState = {
  status: "idle",
  text: "",
  result: null,
  errorCode: null,
  detected: null,
  slow: false,
  failureCount: 0,
  incomplete: false,
  continuing: false,
};

/**
 * Scan state machine for the analysis screen. Owns the request lifecycle only;
 * rendering lives in the components. The pasted text survives every failure.
 */
export function useAnalysis(targetLanguage: SupportedLanguage) {
  const [state, setState] = useState<AnalysisState>(INITIAL);
  // Mirrors state so a double click in the same tick cannot start two scans.
  const scanningRef = useRef(false);
  const textRef = useRef("");
  const slowTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const clearSlowTimer = useCallback(() => {
    if (slowTimerRef.current !== null) {
      clearTimeout(slowTimerRef.current);
      slowTimerRef.current = null;
    }
  }, []);

  useEffect(() => clearSlowTimer, [clearSlowTimer]);

  // Continuing an incomplete result. The server describes every chunk of a
  // passage inside one request, so the web never asks again on its own: only
  // the learner's "scan the rest" tap re-sends the request that produced the
  // result (the server continues from its cached row). A generation number,
  // bumped by any new scan or "scan new", drops a late answer.
  const continueRequestRef = useRef<(() => Promise<PostAnalysisOutcome>) | null>(null);
  const generationRef = useRef(0);

  const stopContinuing = useCallback(() => {
    generationRef.current += 1;
    continueRequestRef.current = null;
  }, []);

  useEffect(() => stopContinuing, [stopContinuing]);

  /** Re-sends the request behind an incomplete result and shows the longer answer. */
  const runContinue = useCallback(async () => {
    const request = continueRequestRef.current;
    if (!request || scanningRef.current) return;

    const generation = generationRef.current;
    setState((current) => ({ ...current, continuing: true }));

    const outcome = await request();

    if (generation !== generationRef.current) return;

    if (!outcome.ok) {
      // The part shown so far stays; the learner can tap to try again.
      setState((current) => ({ ...current, continuing: false }));
      return;
    }

    setState((current) => ({
      ...current,
      result: outcome.result,
      incomplete: !outcome.complete,
      continuing: false,
    }));
  }, []);

  /** Continues the shown incomplete result (the "scan the rest" button). */
  const continueScan = useCallback(() => {
    void runContinue();
  }, [runContinue]);

  const setText = useCallback((text: string) => {
    textRef.current = text;
    setState((current) => ({ ...current, text }));
  }, []);

  const fail = useCallback((code: string, detected: DetectedLanguage | null) => {
    setState((current) => ({
      ...current,
      status: "error",
      result: null,
      errorCode: code,
      detected,
      slow: false,
      failureCount: current.failureCount + 1,
    }));
  }, []);

  /**
   * Runs one analysis request through the shared lifecycle (scanning, slow timer,
   * then result or error). Pasted-text scans and picked video parts both use it.
   * Returns the outcome, or null when a request is already running.
   */
  const analyzeWith = useCallback(
    async (request: () => Promise<PostAnalysisOutcome>): Promise<PostAnalysisOutcome | null> => {
      if (scanningRef.current) return null;

      stopContinuing();
      scanningRef.current = true;
      setState((current) => ({
        ...current,
        status: "scanning",
        errorCode: null,
        detected: null,
        slow: false,
      }));

      clearSlowTimer();
      slowTimerRef.current = setTimeout(() => {
        setState((current) =>
          current.status === "scanning" ? { ...current, slow: true } : current,
        );
      }, SLOW_AFTER_MS);

      const outcome = await request();

      clearSlowTimer();
      scanningRef.current = false;

      if (outcome.ok) {
        setState((current) => ({
          ...current,
          status: "result",
          result: outcome.result,
          errorCode: null,
          detected: null,
          slow: false,
          incomplete: !outcome.complete,
          continuing: false,
        }));

        if (!outcome.complete) continueRequestRef.current = request;
      } else {
        fail(outcome.code, outcome.detected ?? null);
      }

      return outcome;
    },
    [clearSlowTimer, fail, stopContinuing],
  );

  const scan = useCallback(async () => {
    if (scanningRef.current) return;

    const text = textRef.current;
    if (text.trim().length === 0) return;

    // Cheap client checks first: no request, text kept (UI E1 partial, long-text).
    if ([...text.trim()].length < MIN_PASSAGE_CODE_POINTS) {
      fail("ANALYSIS_TEXT_TOO_SHORT", null);
      return;
    }

    if ([...text].length > maxPassageCodePoints(targetLanguage)) {
      fail("ANALYSIS_TEXT_TOO_LONG", null);
      return;
    }

    await analyzeWith(() => postAnalysis(text));
  }, [fail, analyzeWith, targetLanguage]);

  const scanNew = useCallback(() => {
    stopContinuing();
    setState((current) => ({
      ...current,
      status: "idle",
      result: null,
      errorCode: null,
      detected: null,
      slow: false,
      failureCount: 0,
      incomplete: false,
      continuing: false,
    }));
  }, [stopContinuing]);

  return { ...state, setText, scan, scanNew, analyzeWith, continueScan };
}

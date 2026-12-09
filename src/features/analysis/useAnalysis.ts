"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { postAnalysis } from "./analysis-api";
import type { PostAnalysisOutcome } from "./analysis-api";
import type { AnalysisResult, DetectedLanguage } from "./types";

export type AnalysisStatus = "idle" | "scanning" | "result" | "error";

/** Passage bounds in code points, mirroring the server (SCAN-02, SCAN-03). */
export const MIN_PASSAGE_CODE_POINTS = 20;
export const MAX_PASSAGE_CODE_POINTS = 1000;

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
};

const INITIAL: AnalysisState = {
  status: "idle",
  text: "",
  result: null,
  errorCode: null,
  detected: null,
  slow: false,
  failureCount: 0,
};

/**
 * Scan state machine for the analysis screen. Owns the request lifecycle only;
 * rendering lives in the components. The pasted text survives every failure.
 */
export function useAnalysis() {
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
        }));
      } else {
        fail(outcome.code, outcome.detected ?? null);
      }

      return outcome;
    },
    [clearSlowTimer, fail],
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

    if ([...text].length > MAX_PASSAGE_CODE_POINTS) {
      fail("ANALYSIS_TEXT_TOO_LONG", null);
      return;
    }

    await analyzeWith(() => postAnalysis(text));
  }, [fail, analyzeWith]);

  const scanNew = useCallback(() => {
    setState((current) => ({
      ...current,
      status: "idle",
      result: null,
      errorCode: null,
      detected: null,
      slow: false,
      failureCount: 0,
    }));
  }, []);

  return { ...state, setText, scan, scanNew, analyzeWith };
}

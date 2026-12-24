"use client";

import { useCallback, useRef, useState } from "react";
import type { PostAnalysisOutcome } from "../analysis-api";
import { fetchTranscript, postSegmentAnalysis } from "./youtube-api";
import type { Transcript, TranscriptProgress } from "./youtube-api";
import { readScanned, writeScanned } from "./scannedSegments";

export type YouTubePhase = "idle" | "loading" | "ready" | "error";

/** A line shown under the picker that is not an error: the captions were reloaded. */
export type YouTubeNotice = "expired" | null;

type UseYouTubeVideoOptions = {
  /** The shared analysis lifecycle (useAnalysis.analyzeWith); null when one is already running. */
  analyzeWith: (
    request: () => Promise<PostAnalysisOutcome>,
  ) => Promise<PostAnalysisOutcome | null>;
};

/**
 * Link, load and pick state for the YouTube mode. It lives in the workspace, not
 * in the panel, so the loaded parts survive the result view and "Choose another
 * part" returns to them without a second request (D-03). The pasted link is never
 * cleared, on success or failure.
 */
export function useYouTubeVideo({ analyzeWith }: UseYouTubeVideoOptions) {
  const [url, setUrl] = useState("");
  const [phase, setPhase] = useState<YouTubePhase>("idle");
  const [transcript, setTranscript] = useState<Transcript | null>(null);
  // Finished parts of a long video while it loads; null until the server reports any.
  const [progress, setProgress] = useState<TranscriptProgress | null>(null);
  const [errorCode, setErrorCode] = useState<string | null>(null);
  const [failureCount, setFailureCount] = useState(0);
  const [pickedIndex, setPickedIndex] = useState<number | null>(null);
  const [notice, setNotice] = useState<YouTubeNotice>(null);
  // The part the learner last tapped, and a counter that rises each time that part
  // should take focus back (a part failure or a reload), so the panel can restore it.
  const [lastPickedIndex, setLastPickedIndex] = useState<number | null>(null);
  const [partFailureCount, setPartFailureCount] = useState(0);
  // Parts of the loaded video analyzed in this browser, restored from storage per video.
  const [scannedIndexes, setScannedIndexes] = useState<ReadonlySet<number>>(() => new Set());
  // Mirror state so a double submit or double tap in the same tick sends one request.
  const loadingRef = useRef(false);
  const pickingRef = useRef(false);
  // The link the current parts came from; an expired reload re-sends exactly this.
  const loadedUrlRef = useRef<string | null>(null);

  /** Shows a loaded transcript with the marks this browser stored for that video. */
  const showTranscript = useCallback((next: Transcript) => {
    setTranscript(next);
    setScannedIndexes(readScanned(next.videoId, next.chunkerVersion));
  }, []);

  /** Moves to the load-error state for a failed fetch (initial load or expired reload). */
  const failLoad = useCallback((code: string) => {
    setTranscript(null);
    setNotice(null);
    setErrorCode(code);
    setPhase("error");
    setFailureCount((count) => count + 1);
  }, []);

  const load = useCallback(async () => {
    const trimmed = url.trim();
    if (trimmed.length === 0 || loadingRef.current || pickingRef.current) return;

    loadingRef.current = true;
    setPhase("loading");
    setProgress(null);
    setTranscript(null);
    setErrorCode(null);
    setNotice(null);

    const outcome = await fetchTranscript(trimmed, setProgress);

    loadingRef.current = false;

    if (outcome.ok) {
      loadedUrlRef.current = trimmed;
      showTranscript(outcome.transcript);
      setPhase("ready");
      return;
    }

    failLoad(outcome.code);
  }, [url, failLoad, showTranscript]);

  const pick = useCallback(
    async (index: number): Promise<PostAnalysisOutcome | null> => {
      if (!transcript || pickingRef.current || loadingRef.current) return null;

      pickingRef.current = true;
      setPickedIndex(index);
      setLastPickedIndex(index);
      setNotice(null);

      const { videoId, chunkerVersion } = transcript;
      const outcome = await analyzeWith(() => postSegmentAnalysis(videoId, index, chunkerVersion));

      if (outcome?.ok) {
        setScannedIndexes((current) => {
          const next = new Set(current).add(index);

          writeScanned(videoId, chunkerVersion, next);
          return next;
        });
      }

      if (outcome && !outcome.ok) {
        if (outcome.code === "YOUTUBE_TRANSCRIPT_EXPIRED") {
          // The server's cached captions are gone. Reload them exactly once for this
          // tap, then let the learner tap again: no automatic re-analysis, so no loop
          // and no scan is spent without a tap (T-05-24).
          setPhase("loading");
          setProgress(null);
          const reload = await fetchTranscript(loadedUrlRef.current ?? url.trim(), setProgress);

          if (reload.ok) {
            showTranscript(reload.transcript);
            setPhase("ready");
            setNotice("expired");
            setPartFailureCount((count) => count + 1);
          } else {
            failLoad(reload.code);
          }
        } else {
          setPartFailureCount((count) => count + 1);
        }
      }

      pickingRef.current = false;
      setPickedIndex(null);

      return outcome;
    },
    [transcript, analyzeWith, url, failLoad, showTranscript],
  );

  return {
    url,
    phase,
    progress,
    transcript,
    errorCode,
    failureCount,
    pickedIndex,
    notice,
    lastPickedIndex,
    partFailureCount,
    scannedIndexes,
    setUrl,
    load,
    /** Re-sends the link in the field after a failure that may pass on its own. */
    retry: load,
    pick,
  };
}

export type YouTubeVideoState = ReturnType<typeof useYouTubeVideo>;

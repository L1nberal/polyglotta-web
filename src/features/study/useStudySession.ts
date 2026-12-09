"use client";

import { useCallback, useEffect, useReducer, useRef } from "react";
import type { SupportedLanguage } from "@/features/analysis/types";
import { checkAnswer, preselectRating, type AnswerCheck } from "./answer-check";
import { buildCloze, type ClozeResult } from "./cloze";
import { browserTimeZone, fetchNextCard, postReview } from "./study-api";
import type { StudyBatch } from "./study-api";
import { studyNoticeKey } from "./study-errors";
import type { EmptyReason, Rating, StudyCard, StudyCounts, StudySummary } from "./types";

export type StudyPhase =
  | "loading"
  | "prompt"
  | "revealed"
  | "submitting"
  | "done"
  | "error"
  | "gone";

export type StudySessionState = {
  phase: StudyPhase;
  card: StudyCard | null;
  cloze: ClozeResult | null;
  counts: StudyCounts | null;
  /** What the learner typed for the current card (empty string is a valid answer, D-10). */
  typed: string;
  /** Verdict of the typed answer against the accepted forms; null until revealed. */
  check: AnswerCheck | null;
  /** The highlighted rating: pre-selected on reveal, changed by 1-4, confirmed by the learner (D-09, D-11). */
  selected: Rating | null;
  hintUsed: boolean;
  emptyReason: EmptyReason | null;
  summary: StudySummary | null;
  /** Ratings the server applied since this page was opened (D-20: limit screen versus summary). */
  ratedThisVisit: number;
  /** Stable API code of the last failure of a next-card request. */
  errorCode: string | null;
  /** Key (under `study`) of the notice shown until the next rating starts; null when none. */
  notice: string | null;
  /** Stable API code of a rating that was not saved; the reveal and selection stay (D-21). */
  ratingError: string | null;
};

export type StudySessionAction =
  | {
      type: "loaded";
      batch: StudyBatch;
      targetLanguage: SupportedLanguage;
      /** Present on a review answer: false is a stale or duplicate submit (D-21). */
      applied?: boolean;
    }
  | { type: "answered"; typed: string; targetLanguage: SupportedLanguage }
  | { type: "select"; rating: Rating }
  | { type: "rating"; rating: Rating }
  | { type: "hint" }
  | { type: "failed"; code: string }
  | { type: "retry" }
  | { type: "stale"; noticeKey: string }
  | { type: "ratingFailed"; code: string };

export const initialStudySessionState: StudySessionState = {
  phase: "loading",
  card: null,
  cloze: null,
  counts: null,
  typed: "",
  check: null,
  selected: null,
  hintUsed: false,
  emptyReason: null,
  summary: null,
  ratedThisVisit: 0,
  errorCode: null,
  notice: null,
  ratingError: null,
};

/** Pure state machine of one study visit: loading, prompt, revealed, submitting, done, error. */
export function studySessionReducer(
  state: StudySessionState,
  action: StudySessionAction,
): StudySessionState {
  switch (action.type) {
    case "loaded": {
      const { batch, targetLanguage } = action;
      const ratedThisVisit = state.ratedThisVisit + (action.applied === true ? 1 : 0);
      // A stale answer (applied: false) is never an error; a notice set before a refetch carries over.
      const notice = action.applied === false ? "notice.alreadyRated" : state.notice;

      if (batch.card === null) {
        return {
          ...initialStudySessionState,
          ratedThisVisit,
          notice,
          phase: "done",
          counts: batch.counts,
          emptyReason: batch.emptyReason ?? null,
          summary: batch.summary ?? null,
        };
      }

      return {
        ...initialStudySessionState,
        ratedThisVisit,
        notice,
        phase: "prompt",
        card: batch.card,
        cloze: buildCloze(batch.card, targetLanguage),
        counts: batch.counts,
      };
    }
    case "answered": {
      if (state.phase !== "prompt" || !state.cloze) {
        return state;
      }

      // The typed text only pre-selects a rating; it never leaves the browser (D-09).
      const check = checkAnswer(action.typed, state.cloze.acceptedAnswers, action.targetLanguage);

      return {
        ...state,
        phase: "revealed",
        typed: action.typed,
        check,
        selected: preselectRating(check.verdict, state.hintUsed),
      };
    }
    case "select":
      return state.phase === "revealed" ? { ...state, selected: action.rating } : state;
    case "rating":
      return state.phase === "revealed"
        ? { ...state, phase: "submitting", selected: action.rating, notice: null, ratingError: null }
        : state;
    case "hint":
      return state.phase === "prompt" ? { ...state, hintUsed: true } : state;
    case "failed":
      return action.code === "COLLECTION_NOT_FOUND"
        ? { ...state, phase: "gone", errorCode: action.code, notice: null }
        : { ...state, phase: "error", errorCode: action.code, notice: null };
    case "retry":
      return state.phase === "error"
        ? { ...state, phase: "loading", errorCode: null }
        : state;
    case "stale":
      return state.phase === "submitting" ? { ...state, notice: action.noticeKey } : state;
    case "ratingFailed":
      if (state.phase !== "submitting") {
        return state;
      }

      return action.code === "COLLECTION_NOT_FOUND"
        ? { ...state, phase: "gone", errorCode: action.code }
        : { ...state, phase: "revealed", ratingError: action.code };
  }
}

type UseStudySessionOptions = {
  collectionId: string;
  targetLanguage: SupportedLanguage;
};

/**
 * Drives one study visit: fetches the next card once on mount with the
 * browser's IANA zone (D-14), reveals on a typed answer (D-10), and saves a
 * confirmed rating at once (D-21); the review answer carries the next card, so
 * there is no loading screen between cards.
 */
export function useStudySession({ collectionId, targetLanguage }: UseStudySessionOptions) {
  const [state, dispatch] = useReducer(studySessionReducer, initialStudySessionState);
  const started = useRef(false);
  const timeZone = useRef<string | null>(null);
  const saving = useRef(false);

  const loadNext = useCallback(
    (zone: string) =>
      fetchNextCard(collectionId, zone).then((outcome) => {
        if (outcome.ok) {
          dispatch({ type: "loaded", batch: outcome, targetLanguage });
        } else {
          dispatch({ type: "failed", code: outcome.code });
        }
      }),
    [collectionId, targetLanguage],
  );

  useEffect(() => {
    // React strict mode runs effects twice in development; fetch only once.
    if (started.current) {
      return;
    }

    started.current = true;
    const zone = browserTimeZone();

    if (!zone) {
      dispatch({ type: "failed", code: "STUDY_INVALID_TIME_ZONE" });
      return;
    }

    timeZone.current = zone;
    void loadNext(zone);
  }, [loadNext]);

  /** Repeats the failed fetch of the next card (Try again). */
  const retry = useCallback(() => {
    const zone = timeZone.current;

    if (!zone) {
      return;
    }

    dispatch({ type: "retry" });
    void loadNext(zone);
  }, [loadNext]);

  const submitAnswer = useCallback(
    (typed: string) => {
      dispatch({ type: "answered", typed, targetLanguage });
    },
    [targetLanguage],
  );

  /** Moves the highlight to another rating; only while revealed, never submits (D-11). */
  const select = useCallback((rating: Rating) => {
    dispatch({ type: "select", rating });
  }, []);

  const confirmRating = useCallback(
    (rating: Rating) => {
      const zone = timeZone.current;
      const { card, phase } = state;

      if (phase !== "revealed" || !card || !zone || saving.current) {
        return;
      }

      saving.current = true;
      dispatch({ type: "rating", rating });
      void postReview(collectionId, { cardId: card.id, rating, reps: card.reps, timeZone: zone })
        .then((outcome) => {
          // Release the guard together with the state change below, so a retry tap is never dropped.
          saving.current = false;
          // `applied: false` (a stale or duplicate submit) is still a success (D-21).
          if (outcome.ok) {
            dispatch({
              type: "loaded",
              batch: outcome,
              targetLanguage,
              applied: outcome.applied,
            });

            return;
          }

          const noticeKey = studyNoticeKey(outcome.code);

          if (noticeKey) {
            // The queue changed underneath the learner: say so and ask the server again.
            dispatch({ type: "stale", noticeKey });
            void loadNext(zone);
          } else {
            dispatch({ type: "ratingFailed", code: outcome.code });
          }
        });
    },
    [collectionId, loadNext, state, targetLanguage],
  );

  /** Reveals the first letter of the answer for the current card (D-04); returns it. */
  const useHint = useCallback((): string | null => {
    if (state.phase !== "prompt" || !state.cloze) {
      return null;
    }

    dispatch({ type: "hint" });

    return state.cloze.hintChar;
  }, [state.cloze, state.phase]);

  return { state, submitAnswer, select, confirmRating, useHint, retry };
}

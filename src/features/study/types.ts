import type { Level, Pos } from "@/features/analysis/types";

/** Again, Hard, Good, Easy (D-08). */
export type Rating = 1 | 2 | 3 | 4;

/**
 * One card of GET .../study/next (contract of plan 04-01). `word` is the
 * display word; `reps` is echoed back on submit. No schedule internals are
 * ever returned by the API.
 */
export type StudyCard = {
  id: string;
  word: string;
  lemma: string;
  surface: string | null;
  pos: Pos | null;
  cefr: Level | null;
  meaning: string | null;
  phonetic: string | null;
  example: string | null;
  reps: number;
};

export type StudyCounts = { new: number; learning: number; review: number };

/** Why the queue is empty: decides between the summary and the empty screens. */
export type EmptyReason = "no-cards" | "nothing-due" | "limit-reached" | "finished";

export type StudySummary = {
  studied: number;
  correctPercent: number;
  nextDue: { at: string; count: number } | null;
};

/** GET|PUT .../study/settings. Learning steps travel as one string such as "1m 10m". */
export type StudySettings = {
  newCardsPerDay: number;
  maxReviewsPerDay: number;
  learningSteps: string;
};

/** The strict body of POST .../study/reviews (D-21). */
export type ReviewBody = {
  cardId: string;
  rating: Rating;
  reps: number;
  timeZone: string;
};

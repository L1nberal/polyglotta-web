import type { StudySettings } from "./types";

/** Mirrors the API's strict settings schema; the server stays the authority (T-04-28). */
export const NEW_CARDS_MAX = 200;
export const MAX_REVIEWS_MAX = 1000;
export const STEPS_MAX_COUNT = 4;
const STEP_MAX_MINUTES = 1440;

const STEP_TOKEN = /^([1-9]\d{0,3})([mhd])$/;
const DIGITS = /^\d{1,4}$/;
const UNIT_MINUTES = { m: 1, h: 60, d: 1440 } as const;

export type SettingsFormValues = {
  newCardsPerDay: string;
  maxReviewsPerDay: string;
  learningSteps: string;
};

export type SettingsFieldName = keyof SettingsFormValues;

/** Catalog keys under `study.settings.errors`, one per failing field. */
export type SettingsFormErrors = Partial<{
  newCardsPerDay: "newInvalid";
  maxReviewsPerDay: "reviewsInvalid";
  learningSteps: "stepsInvalid";
}>;

export type SettingsValidation =
  | { ok: true; value: StudySettings }
  | { ok: false; errors: SettingsFormErrors };

/** Field order on screen: the first invalid field takes focus. */
export const SETTINGS_FIELD_ORDER: readonly SettingsFieldName[] = [
  "newCardsPerDay",
  "maxReviewsPerDay",
  "learningSteps",
];

/**
 * Digits only (no sign, point or exponent) within 0..max, as the API demands an
 * integer. Returns null for anything else.
 */
function parseLimit(text: string, max: number): number | null {
  const trimmed = text.trim();

  if (!DIGITS.test(trimmed)) {
    return null;
  }

  const value = Number(trimmed);

  return value <= max ? value : null;
}

/**
 * Parses learning steps such as "1m 10m": 1-4 tokens separated by single
 * spaces, each a positive whole number plus m, h or d, from 1m to 1d, each
 * strictly longer than the one before. Returns the normalized string, or null.
 */
export function parseStepsInput(text: string): string | null {
  const trimmed = text.trim();

  if (trimmed.length === 0) {
    return null;
  }

  const tokens = trimmed.split(" ");

  if (tokens.length > STEPS_MAX_COUNT) {
    return null;
  }

  let previous = 0;

  for (const token of tokens) {
    const match = STEP_TOKEN.exec(token);

    if (!match) {
      return null;
    }

    const minutes = Number(match[1]) * UNIT_MINUTES[match[2] as keyof typeof UNIT_MINUTES];

    if (minutes < 1 || minutes > STEP_MAX_MINUTES || minutes <= previous) {
      return null;
    }

    previous = minutes;
  }

  return tokens.join(" ");
}

/** Validates the three text fields exactly as the API will, with one error per failing field. */
export function validateSettingsForm(values: SettingsFormValues): SettingsValidation {
  const newCardsPerDay = parseLimit(values.newCardsPerDay, NEW_CARDS_MAX);
  const maxReviewsPerDay = parseLimit(values.maxReviewsPerDay, MAX_REVIEWS_MAX);
  const learningSteps = parseStepsInput(values.learningSteps);
  const errors: SettingsFormErrors = {};

  if (newCardsPerDay === null) errors.newCardsPerDay = "newInvalid";
  if (maxReviewsPerDay === null) errors.maxReviewsPerDay = "reviewsInvalid";
  if (learningSteps === null) errors.learningSteps = "stepsInvalid";

  if (newCardsPerDay === null || maxReviewsPerDay === null || learningSteps === null) {
    return { ok: false, errors };
  }

  return { ok: true, value: { newCardsPerDay, maxReviewsPerDay, learningSteps } };
}

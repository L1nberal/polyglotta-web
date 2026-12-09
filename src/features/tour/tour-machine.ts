/**
 * Pure state for the first-entry tour (D-16, D-17). No React, no DOM globals, so
 * the rules are unit-tested with plain objects.
 */

/** The five steps in their fixed order; `target` is the `data-tour` attribute value. */
export const TOUR_STEPS = [
  { id: "input", target: "input" },
  { id: "scan", target: "scan" },
  { id: "words", target: "words" },
  { id: "save", target: "save" },
  { id: "collections", target: "collections" },
] as const;

export type TourStepId = (typeof TOUR_STEPS)[number]["id"];

/** A first-run tour waits this long so a learner who starts typing straight away is never interrupted. */
export const AUTO_START_DELAY_MS = 600;

export type TourState = { index: number; open: boolean };

export type TourAction = "next" | "back" | "close";

const LAST_INDEX = TOUR_STEPS.length - 1;

export const initialTourState: TourState = { index: 0, open: true };

export function tourReducer(state: TourState, action: TourAction): TourState {
  switch (action) {
    case "next":
      return state.index >= LAST_INDEX
        ? { ...state, open: false }
        : { ...state, index: state.index + 1 };
    case "back":
      return { ...state, index: Math.max(0, state.index - 1) };
    case "close":
      return { ...state, open: false };
  }
}

/** The cut-out is drawn this many pixels larger than its target on every side. */
export const SPOTLIGHT_PADDING = 8;

export type ResolvedTarget = { kind: "element"; el: HTMLElement } | { kind: "centered" };

/** An element occupies layout (not display:none, not inside a hidden tab or collapsed panel). */
const occupiesLayout = (el: HTMLElement): boolean => el.getClientRects().length > 0;

/**
 * The element a step spotlights: the first `[data-tour=<target>]` that is on screen, or
 * `centered` when there is none (idle screen has no Words panel or Save button; below `lg`
 * the Words panel sits behind an inactive tab). The tour never switches tabs or modes to
 * reveal a target (UI-SPEC A3). `isVisible` is injectable so the rule is testable without layout.
 */
export function resolveTarget(
  stepId: TourStepId,
  doc: Pick<Document, "querySelectorAll">,
  isVisible: (el: HTMLElement) => boolean = occupiesLayout,
): ResolvedTarget {
  const step = TOUR_STEPS.find((candidate) => candidate.id === stepId);
  if (!step) return { kind: "centered" };

  const candidates = doc.querySelectorAll<HTMLElement>(`[data-tour="${step.target}"]`);
  for (const el of Array.from(candidates)) {
    if (isVisible(el)) return { kind: "element", el };
  }

  return { kind: "centered" };
}

export type AutoStartInput = {
  tourCompletedAt: string | null | undefined;
  /** The idle Analyze input is on screen. */
  hasInput: boolean;
  /** A scan or transcript load is running (an aria-busy element exists). */
  busy: boolean;
  /** The learner has already typed or pressed submit. */
  typed: boolean;
};

/**
 * Only a strict `null` starts a first-run tour: an ISO string means seen and an
 * absent field means unknown, which reads as seen (same defensive reading as wordLevels).
 */
export function shouldAutoStart({ tourCompletedAt, hasInput, busy, typed }: AutoStartInput): boolean {
  return tourCompletedAt === null && hasInput && !busy && !typed;
}

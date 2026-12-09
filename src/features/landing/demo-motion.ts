/**
 * Pure motion decisions and constants for the landing page (D-06, D-07).
 * No GSAP import here: this module is safe to load anywhere and is shared by
 * the lazily loaded motion modules and their tests.
 */

/** Pause between two runs of the hero demo loop, in seconds (UI-SPEC "Timeline"). */
export const DEMO_REPEAT_DELAY = 1.2;

/** ScrollTrigger start for the one-time reveals of steps and feature cards. */
export const REVEAL_START = "top 85%";

/** Media query under which any landing motion is created (D-08). */
export const MOTION_OK_QUERY = "(prefers-reduced-motion: no-preference)";

/**
 * Media query under which the pinned How it works scene is created (D-22): a large and tall
 * screen with motion allowed. Shared by the pinned scene, the reveals and their tests.
 */
export const PIN_QUERY =
  "(min-width: 1024px) and (min-height: 640px) and (prefers-reduced-motion: no-preference)";

/**
 * Media query under which the pinned hero ride is created (G-06-3 M4): a laptop-sized window, neither
 * short nor very tall, with motion allowed. Phones, tablets, short or tall windows and reduced motion
 * keep the static hero. Mirrors the CSS `hero-fit` variant's size range.
 */
export const PIN_HERO_QUERY =
  "(min-width: 1024px) and (min-height: 640px) and (max-height: 960px) and (prefers-reduced-motion: no-preference)";

/** Media query under which the landing parallax is created: large screens with motion allowed. */
export const PARALLAX_QUERY = "(min-width: 1024px) and (prefers-reduced-motion: no-preference)";

/** Beat times of the hero demo timeline, in seconds (UI-SPEC "Hero demo" beat table). */
export const BEATS = {
  passageIn: 0,
  passageInDuration: 0.6,
  scanStart: 0.8,
  scanDuration: 1.6,
  /** Underline times: the scan line passes each word. */
  underlines: [1.2, 1.6, 2.0],
  underlineDuration: 0.3,
  scanFadeStart: 2.4,
  scanFadeDuration: 0.4,
  selectStart: 3.4,
  selectDuration: 0.3,
  cardStart: 4.0,
  cardDuration: 0.6,
  savedStart: 5.4,
  savedDuration: 0.3,
  fadeOutStart: 8.0,
  fadeOutDuration: 0.5,
  /** Scene 2 (visual refresh): each highlighted word pops scale 1 to 1.12 to 1. */
  popScale: 1.12,
  popDuration: 0.3,
  /** Selection ring and fill grow from this scale to 1. */
  selectScaleFrom: 0.8,
  /** Flashcard swings in from this offset, rotation and scale over cardDuration. */
  cardFromY: 32,
  cardFromRotation: -4,
  cardFromScale: 0.92,
  /** Saved badge grows from this scale to 1. */
  savedScaleFrom: 0.5,
  /** Saved sparks: duration of each flight, delay between sparks and travel in px. */
  sparkDuration: 0.6,
  sparkStagger: 0.05,
  sparkTravel: 24,
} as const;

/**
 * Where the loop is when every element equals the server-rendered final frame:
 * after the last Saved spark has faded (5.4 + 2 x 0.05 + 0.6 = 6.1) and before
 * the fade-out at 8.0. A motion chunk that arrives after the CSS fail-safe has
 * already shown the finished frame seeks here instead of resetting it.
 */
export const DEMO_HOLD_START = 6.2;

/** Unit directions the three Saved sparks fly in (up-left, up, down-right). */
export const SPARK_DIRECTIONS: ReadonlyArray<readonly [number, number]> = [
  [-Math.SQRT1_2, -Math.SQRT1_2],
  [0, -1],
  [Math.SQRT1_2, Math.SQRT1_2],
];

/**
 * Whether the hero demo timeline should be running. All three inputs must allow
 * it: the visitor has not paused it, the demo is on screen and the tab is
 * visible. The visitor's own Pause wins over scroll and visibility (WCAG 2.2.2).
 */
export function shouldPlay(state: { manual: boolean; inView: boolean; hidden: boolean }): boolean {
  return !state.manual && state.inView && !state.hidden;
}

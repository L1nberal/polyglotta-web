/**
 * Media query and engine limits for the app and auth motion layer (D-25, D-08).
 * No GSAP import here. It is redeclared instead of imported from features/landing because
 * the D-25 folder rule forbids features/motion from reaching the landing feature.
 */

/** Media query under which any app or auth motion is created (D-08). */
export const MOTION_OK_QUERY = "(prefers-reduced-motion: no-preference)";

/** A module that starts later than this after navigation never greets present content. */
export const GREET_WINDOW_MS = 2500;

/** An opacity entrance is forced to completion this long after its due end. */
export const FAILSAFE_MS = 500;

/** Content nodes that may be tweened at once (UI-SPEC Scene 8, performance guardrails). */
export const MAX_CONTENT_TWEENS = 40;

/** All nodes, decorations included, that may be tweened at once. */
export const MAX_TOTAL_TWEENS = 60;

/** Bounds for content (anything that is not aria-hidden decoration), safety rule 9. */
export const CONTENT_BOUNDS = {
  /** Largest horizontal offset in px. */
  x: 24,
  /** Largest vertical offset in px. */
  y: 32,
  /** Longest tween of one element in seconds. */
  duration: 0.45,
  /** Most elements in one stagger. */
  staggerCount: 12,
  /** Longest scene (stagger included) in seconds. */
  scene: 1.4,
} as const;

/** What an entrance clears when it ends, so CSS hover lifts keep working (UI-SPEC Scene 8). */
export const CLEAR_PROPS = "transform,opacity,translate,rotate,scale";

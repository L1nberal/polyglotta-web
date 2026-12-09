/**
 * Onboarding recipes (D-25, UI-SPEC Scene 8, O1-O2). No GSAP import, not even a type import: the
 * engine hands in the SceneApi. The wizard keeps the same buttons across its two steps (React reuses
 * them), so a step change is an attribute change, never an insertion: the choices are tweened in
 * place, the focused button node, the heading and the error text are never replaced or delayed, and
 * nothing exits.
 */
import type { SceneApi, SceneRecipe } from "../observe-scenes";

const CHOICES = '[data-motion="wizard-choice"]';
const PILLS = '[data-motion="progress-pill"]';

/** Reset after a decoration finished, so the stylesheet is back in charge. */
const DECORATION_CLEAR = "transform,transformOrigin";

/** Decorations pop from a little smaller, like the landing and auth bubbles. */
function pop(targets: unknown, api: SceneApi, stagger: number): void {
  api.decorate(
    targets,
    { scale: 0.8 },
    { scale: 1, duration: 0.4, stagger, ease: "back.out(2)", clearProps: DECORATION_CLEAR },
  );
}

export const ONBOARDING_RECIPES: readonly SceneRecipe[] = [
  {
    // O1 greet: the language choices hop like the collection tiles (C1, stagger 0.07), the pills pop.
    id: "O1",
    hook: "wizard",
    present(wizard, api) {
      api.greet(Array.from(wizard.querySelectorAll<HTMLElement>(CHOICES)), {
        keyframes: [
          { y: -6, duration: 0.2 },
          { y: 0, duration: 0.2 },
        ],
        stagger: 0.07,
      });
      pop(Array.from(wizard.querySelectorAll<HTMLElement>(PILLS)), api, 0.08);
    },
    // O2 step transition: the choices slide in from the side the flow moves towards; the pill of the new
    // step grows from the left. The step number is the only thing the wizard exposes (data-step).
    attribute(wizard, api, change) {
      if (change.name !== "data-step" || change.target !== wizard) return;
      const next = Number(change.value);
      const previous = Number(change.oldValue);
      if (!Number.isFinite(next) || !Number.isFinite(previous) || next === previous) return;

      const direction = next > previous ? 1 : -1;
      api.enter(
        Array.from(wizard.querySelectorAll<HTMLElement>(CHOICES)),
        { x: 24 * direction, opacity: 0.2 },
        { duration: 0.3, stagger: 0.06, ease: "power2.out" },
      );

      const pill = wizard.querySelectorAll<HTMLElement>(PILLS)[next - 1];
      if (pill) {
        api.decorate(
          pill,
          { scaleX: 0.3, transformOrigin: "left center" },
          { duration: 0.3, ease: "back.out(2)", clearProps: DECORATION_CLEAR },
        );
      }
    },
  },
  {
    // O1 blobs: the two corner decorations pop (they sit on the page, outside the wizard).
    id: "O1-blobs",
    hook: "wizard-blob",
    present(blob, api) {
      pop(blob, api, 0);
    },
  },
];

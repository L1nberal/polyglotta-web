/**
 * Study recipes S1-S4 (D-25, UI-SPEC Scene 8). No GSAP import, not even a type import: the engine
 * hands in the SceneApi. The answer input and every focus target stay untouched: S1 moves the card
 * that holds the input, S2 the block below the cloze sentence, S3 the verdict icon, S4 the summary's
 * tiles, mascot and confetti (never its wrapper or its focused h2). Typing, IME composition, Enter
 * and the rating keys never wait for a tween: the engine finishes tweens on the first key.
 */
import { happySteps } from "@/features/illustration/mascot-motion";
import type { SceneApi, SceneRecipe } from "../observe-scenes";

const all = (scope: ParentNode, selector: string): HTMLElement[] =>
  Array.from(scope.querySelectorAll<HTMLElement>(selector));

/** S3 sparks fly this far from the verdict icon, in px. */
const SPARK_DISTANCE = 20;

/** Pop the verdict icon from small to full size (correct and near). */
function popIcon(icon: HTMLElement, api: SceneApi): void {
  api.enter(icon, { scale: 0.3 }, { duration: 0.3, ease: "back.out(3)" });
}

/** Eight aria-hidden dots fly outward from the icon and fade; they rest at opacity 0 in the markup. */
function flySparks(icon: HTMLElement, api: SceneApi): void {
  const sparks = all(icon.parentElement ?? icon, '[data-motion="verdict-spark"]');
  if (sparks.length === 0) return;
  const angle = (spark: Element): number => (Number(spark.getAttribute("data-angle")) * Math.PI) / 180;
  api.decorate(
    sparks,
    { x: 0, y: 0, opacity: 1 },
    {
      x: (_index: number, spark: Element) => Math.cos(angle(spark)) * SPARK_DISTANCE,
      y: (_index: number, spark: Element) => Math.sin(angle(spark)) * SPARK_DISTANCE,
      opacity: 0,
      duration: 0.6,
      ease: "power2.out",
      clearProps: "transform,opacity",
    },
  );
}

/** Confetti pieces scatter once over 1.2 s and are back at opacity 0 (decoration, rule 9 exception). */
function scatterConfetti(pieces: HTMLElement[], api: SceneApi): void {
  if (pieces.length === 0) return;
  const turn = (index: number): number => (index / pieces.length) * Math.PI * 2;
  api.decorate(
    pieces,
    { x: 0, y: 0, scale: 0.4, opacity: 1 },
    {
      x: (index: number) => Math.cos(turn(index)) * (56 + (index % 3) * 14),
      y: (index: number) => Math.sin(turn(index)) * (30 + (index % 3) * 6) + 12,
      rotation: (index: number) => (index % 2 === 0 ? 200 : -200),
      scale: 1,
      opacity: 0,
      duration: 1.2,
      ease: "power2.out",
      clearProps: "transform,opacity",
    },
  );
}

export const STUDY_RECIPES: readonly SceneRecipe[] = [
  {
    // S1 Next card: the card that holds the answer input comes in from the right.
    id: "S1",
    hook: "study-prompt",
    inserted(card, api) {
      api.enter(card, { x: 24, opacity: 0 }, { duration: 0.3, ease: "power2.out" });
    },
  },
  {
    // S2 Flip to answer: only the wrapper under the cloze sentence is inserted on reveal (it keeps its
    // node while submitting and on a rating error). The icon rides on the same insertion for S3.
    id: "S2",
    hook: "study-reveal",
    nested: ["verdict-icon"],
    inserted(wrapper, api) {
      api.enter(
        wrapper,
        { rotationX: -60, transformOrigin: "top", transformPerspective: 900, opacity: 0.3 },
        { duration: 0.35, ease: "power2.out" },
      );
    },
  },
  {
    // S3 Answer feedback: no card shake and no new colour; the heading text stays still.
    id: "S3",
    hook: "verdict-icon",
    inserted(icon, api) {
      const verdict = icon.getAttribute("data-verdict");
      if (verdict === "correct") {
        popIcon(icon, api);
        flySparks(icon, api);
      } else if (verdict === "near") {
        popIcon(icon, api);
      } else {
        // Wrong and skipped: one gentle wobble that starts and ends at rest.
        api.greet(icon, {
          keyframes: [
            { rotation: -10, duration: 0.13, ease: "power1.out" },
            { rotation: 8, duration: 0.13, ease: "power1.inOut" },
            { rotation: 0, duration: 0.14, ease: "power1.in" },
          ],
        });
      }
    },
  },
  {
    // S4 Summary: the wrapper holds the focused h2 and never moves; its children celebrate once.
    id: "S4",
    hook: "study-summary",
    inserted(summary, api) {
      const tiles = all(summary, '[data-motion="stat-tile"]');
      if (tiles.length > 0) api.enter(tiles, { y: 16, opacity: 0 }, { duration: 0.3, stagger: 0.1 });

      const mascot = summary.querySelector<HTMLElement>('[data-motion="summary-mascot"]');
      if (mascot) {
        api.greet(mascot, {
          keyframes: [
            { y: -14, duration: 0.2, ease: "power2.out" },
            { y: 0, duration: 0.25, ease: "bounce.out" },
          ],
        });
        // M10: the drawing grins once (the MASCOT_HAPPY values, 0.6 s, back at rest, no idle loop).
        const drawing = mascot.querySelector("svg");
        if (drawing) {
          for (const step of happySteps(drawing)) api.decorate(step.target, step.from, step.to);
        }
      }

      scatterConfetti(all(summary, "[data-confetti-piece]"), api);
    },
  },
];

/**
 * Sign-in and sign-up recipes (D-25, UI-SPEC Scene 8, U1-U3). No GSAP import, not even a type import:
 * the engine hands in the SceneApi. Nothing here hides anything: every entrance is a fromTo that ends
 * at rest, inputs are never targets (only their wrappers move), and the greet is skipped when a field
 * or any control inside the card already has focus.
 */
import type { SceneApi, SceneRecipe } from "../observe-scenes";

/** Reset after a decoration finished: lets CSS offsets (lg:translate-x-8) apply again. */
const DECORATION_CLEAR = "transform,translate,rotate,scale";

/** Delay between the first and the next bubble, in seconds. */
const BUBBLE_STEP = 0.1;
/** The float starts when the pops are done; each bubble drifts a little later than the one before. */
const FLOAT_START = 0.5;
const FLOAT_STEP = 0.15;
/** One yoyo leg: up or down. Repeat 3 = up, down, up, down = two float cycles. */
const FLOAT_LEG = 0.8;
const FLOAT_REPEATS = 3;

/** Position of a node among its element siblings, so a decoration group can stagger without a shared call. */
function indexAmongSiblings(node: HTMLElement): number {
  const siblings = node.parentElement ? Array.from(node.parentElement.children) : [node];
  return Math.max(0, siblings.indexOf(node));
}

/** The visible fields of a form change (tab switch): each inserted wrapper enters, inputs stay still. */
function enterFields(field: HTMLElement, api: SceneApi): void {
  const group = Array.from(field.parentElement?.children ?? [field]).filter(
    (sibling): sibling is HTMLElement => sibling instanceof HTMLElement && sibling.getAttribute("data-motion") === "auth-field",
  );
  // The engine reports one handler call per inserted wrapper; the first one tweens the whole group once so
  // the stagger is real and the wrappers never get a second tween each.
  if (group[0] !== field) return;
  api.enter(group, { x: 16, opacity: 0.2 }, { duration: 0.25, stagger: 0.04, ease: "power2.out" });
}

export const AUTH_RECIPES: readonly SceneRecipe[] = [
  {
    // U1 card: a gentle pulse once, unless the visitor is already in the card.
    id: "U1-card",
    hook: "auth-card",
    present(card, api) {
      const focused = card.ownerDocument.activeElement;
      if (focused && card.contains(focused)) return;
      api.greet(card, {
        keyframes: [
          { scale: 1.015, duration: 0.2 },
          { scale: 1, duration: 0.2 },
        ],
      });
    },
    // U2: a card that arrives with a client navigation (sign-in <-> sign-up) comes up from below.
    inserted(card, api) {
      api.enter(
        card,
        { y: 32, scale: 0.97, opacity: 0 },
        { duration: 0.45, ease: "back.out(1.4)" },
      );
    },
  },
  {
    // U1 mascot: one bounce.
    id: "U1-mascot",
    hook: "auth-mascot",
    present(mascot, api) {
      api.greet(mascot, {
        keyframes: [
          { y: -8, duration: 0.225 },
          { y: 0, duration: 0.225 },
        ],
      });
    },
  },
  {
    // U1 bubbles: pop, then float two cycles. Decorations (aria-hidden), so no content bounds, but
    // everything is finished within 5 s: 0.5 + 0.3 (stagger) + 4 x 0.8 = 4.0 s at most.
    id: "U1-bubble",
    hook: "auth-bubble",
    present(bubble, api) {
      const index = indexAmongSiblings(bubble);
      api.decorate(bubble, { scale: 0.8 }, { scale: 1, duration: 0.4, delay: index * BUBBLE_STEP, ease: "back.out(2)" });
      api.decorate(
        bubble,
        { y: 0 },
        {
          y: -6,
          duration: FLOAT_LEG,
          delay: FLOAT_START + index * FLOAT_STEP,
          repeat: FLOAT_REPEATS,
          yoyo: true,
          ease: "sine.inOut",
          clearProps: DECORATION_CLEAR,
        },
      );
    },
  },
  {
    // U2 verification state: the verify card enters like the auth card and its mascot pops. The mascot is
    // inside the entering card, so it is named in `nested` and handled by its own recipe below.
    id: "U2-verify",
    hook: "verify-card",
    nested: ["verify-mascot"],
    inserted(card, api) {
      api.enter(
        card,
        { y: 32, scale: 0.97, opacity: 0 },
        { duration: 0.45, ease: "back.out(1.4)" },
      );
    },
  },
  {
    id: "U2-verify-mascot",
    hook: "verify-mascot",
    inserted(mascot, api) {
      api.decorate(mascot, { scale: 0.5 }, { scale: 1, duration: 0.45, ease: "back.out(2)", clearProps: DECORATION_CLEAR });
    },
  },
  {
    // U3 tab switch: the new form's field wrappers slide in; the inputs inside never get a tween.
    id: "U3",
    hook: "auth-field",
    inserted: enterFields,
  },
];

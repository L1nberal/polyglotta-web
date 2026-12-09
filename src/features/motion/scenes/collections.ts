/**
 * Collections recipes C1-C4 (D-25, UI-SPEC Scene 8). No GSAP import, not even a type import: the
 * engine hands in the SceneApi. Only tiles and card rows that are inserted enter, at most 8 per
 * batch; tiles that are already painted only hop inside the greet window; nothing animates on
 * removal and the `<li>` focus targets (`tabIndex -1`) are never a target.
 *
 * A recipe sees one node per call, so a stagger is a per-node delay. The position of a node in its
 * batch comes from a counter that restarts in the next microtask: the engine runs one batch's
 * handlers synchronously inside a single observer callback.
 */
import { happySteps } from "@/features/illustration/mascot-motion";
import type { SceneApi, SceneRecipe } from "../observe-scenes";

/** Tiles and rows that move in one go; the rest simply appear. */
const MAX_ENTERING = 8;
const TILE_STAGGER = 0.05;

/** Position of a node in the batch the engine is handling right now. */
function batchCounter(): () => number {
  let next = 0;
  return () => {
    if (next === 0) queueMicrotask(() => (next = 0));
    return next++;
  };
}

const tileBatch = batchCounter();
const rowBatch = batchCounter();

/** Put an attribute back to the markup React rendered (null removes it). */
function restoreAttribute(node: Element, name: string, value: string | null): void {
  if (value === null) node.removeAttribute(name);
  else node.setAttribute(name, value);
}

/**
 * CardFan: the two tilted cards spread from rotation 0 to their own angle. The angle and pivot come
 * from the card's own `transform="rotate(a cx cy)"`, so the recipe never hard-codes the drawing. The
 * markup is restored when the tween ends, because GSAP rewrites an SVG transform attribute.
 */
function spreadFan(cards: HTMLElement[], api: SceneApi): void {
  for (const card of cards) {
    const rotate = /rotate\(\s*(-?[\d.]+)(?:[\s,]+(-?[\d.]+)[\s,]+(-?[\d.]+))?\s*\)/.exec(
      card.getAttribute("transform") ?? "",
    );
    const angle = rotate ? Number(rotate[1]) : 0;
    if (!angle) continue;
    const transform = card.getAttribute("transform");
    const style = card.getAttribute("style");
    const origin = rotate?.[2] !== undefined ? { svgOrigin: `${rotate[2]} ${rotate[3]}` } : {};
    api.decorate(
      card,
      { rotation: 0, ...origin },
      {
        rotation: angle,
        duration: 0.45,
        ease: "back.out(1.4)",
        onComplete: () => {
          restoreAttribute(card, "transform", transform);
          restoreAttribute(card, "style", style);
          card.removeAttribute("data-svg-origin");
        },
      },
    );
  }
}

/** A mascot wiggle that starts and ends at rest. It turns the drawing, not its (possibly wide) box. */
function wiggle(art: HTMLElement, api: SceneApi): void {
  const mascot = art.querySelector<SVGElement>("svg") ?? art;
  api.greet(mascot, {
    keyframes: [
      { rotation: -8, duration: 0.15, ease: "power1.out" },
      { rotation: 8, duration: 0.15, ease: "power1.inOut" },
      { rotation: 0, duration: 0.15, ease: "power1.in" },
    ],
  });
}

/** The wiggle's length: the happy expression starts when it is over. */
const WIGGLE_LENGTH = 0.45;

/**
 * M10: a mascot grins once after the wiggle, with the MASCOT_HAPPY values (0.6 s, back at rest, no idle
 * loop). An art without a hooked mascot (a drawing that is not the mascot) gives no steps.
 */
function grin(art: HTMLElement, api: SceneApi): void {
  const mascot = art.querySelector("svg");
  if (!mascot) return;
  for (const step of happySteps(mascot)) api.decorate(step.target, step.from, { ...step.to, delay: WIGGLE_LENGTH });
}

function playEmptyArt(art: HTMLElement, api: SceneApi): void {
  const cards = Array.from(art.querySelectorAll<HTMLElement>("[data-fan-card]"));
  if (cards.length > 0) spreadFan(cards, api);
  else {
    wiggle(art, api);
    grin(art, api);
  }
}

export const COLLECTIONS_RECIPES: readonly SceneRecipe[] = [
  {
    // C1 Grid greet: tiles that are already painted hop once, only just after navigation.
    id: "C1",
    hook: "tile",
    present(tile, api) {
      const tiles = Array.from(tile.closest("ul")?.querySelectorAll('[data-motion="tile"]') ?? [tile]);
      const index = tiles.indexOf(tile);
      if (index < 0 || index >= MAX_ENTERING) return;
      api.greet(tile, {
        keyframes: [
          { y: -6, duration: 0.2, ease: "power2.out" },
          { y: 0, duration: 0.2, ease: "power2.in" },
        ],
        delay: index * TILE_STAGGER,
      });
    },
  },
  {
    // C2 Tile enter: tiles inserted by navigation or by creating a collection. One tile pops alone.
    id: "C2",
    hook: "tile",
    inserted(tile, api) {
      const index = tileBatch();
      if (index >= MAX_ENTERING) return;
      api.enter(
        tile,
        { y: 24, scale: 0.96, opacity: 0 },
        { duration: 0.35, ease: "back.out(1.4)", delay: index * TILE_STAGGER },
      );
    },
  },
  {
    // C3 Card rows: the inner Card only (never the `<li>`); painted rows and deletion do nothing.
    id: "C3",
    hook: "card-row",
    inserted(row, api) {
      if (rowBatch() >= MAX_ENTERING) return;
      api.enter(row, { y: 16, opacity: 0 }, { duration: 0.3 });
    },
  },
  {
    // C4 Empty and not-found art (collections, collection detail, not-found and the study empty states).
    id: "C4",
    hook: "empty-art",
    present: playEmptyArt,
    inserted: playEmptyArt,
  },
];

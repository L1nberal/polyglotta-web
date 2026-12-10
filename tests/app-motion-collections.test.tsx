// @vitest-environment jsdom
import { act, cleanup, render } from "@testing-library/react";
import { renderToStaticMarkup } from "react-dom/server";
import { gsap } from "gsap";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { CardFan } from "@/features/illustration/CardFan";
import { Mascot } from "@/features/illustration/Mascot";
import { COLLECTIONS_RECIPES } from "@/features/motion/scenes/collections";
import { observeScenes } from "@/features/motion/observe-scenes";
import { installMotionStubs, setReducedMotion } from "./helpers-motion";

// These cases insert plain DOM to stand for what React renders on a client navigation;
// hydration safety (isReactOwned) has its own test in app-motion-hydration.test.tsx.
vi.mock("@/features/motion/observe-scenes", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/features/motion/observe-scenes")>()),
  isReactOwned: () => true,
}));

/**
 * Collections recipes C1-C4 (D-25, UI-SPEC Scene 8) with real GSAP in jsdom: fixtures have the shape of
 * the real markup (hooks from plan 06-20). Present tiles only hop inside the greet window; only
 * inserted tiles and rows enter (at most 8); reordering replays nothing; deletion has no tween.
 */

installMotionStubs();
const { default: AppMotion } = await import("@/features/motion/AppMotion");

const stops: Array<() => void> = [];

/** Mount the engine on a page that already holds hooked nodes (they are "present"). */
function startEngine(extra: { startedAt?: number } = {}): void {
  stops.push(observeScenes({ root: document.body, tweener: gsap, recipes: COLLECTIONS_RECIPES, ...extra }));
}

/** A grid of `count` tiles (CollectionGrid: ul > li > Card[data-motion=tile]). */
function tileGrid(count: number): HTMLElement {
  const grid = document.createElement("ul");
  grid.innerHTML = Array.from(
    { length: count },
    (_, i) => `<li><div data-motion="tile"><a href="/c/${i}">Collection ${i}</a></div></li>`,
  ).join("");
  return grid;
}

/** A card list (CardList: ul > li[tabindex=-1] > CardItem[data-motion=card-row]). */
function rowList(count: number): HTMLElement {
  const list = document.createElement("ul");
  list.innerHTML = Array.from(
    { length: count },
    (_, i) => `<li tabindex="-1"><div data-motion="card-row"><span>word ${i}</span><button type="button">Delete</button></div></li>`,
  ).join("");
  return list;
}

function emptyArt(svg: string): HTMLElement {
  const art = document.createElement("div");
  art.setAttribute("data-motion", "empty-art");
  art.setAttribute("aria-hidden", "true");
  art.innerHTML = svg;
  return art;
}

const fanMarkup = () => renderToStaticMarkup(<CardFan />);
const mascotMarkup = () => renderToStaticMarkup(<Mascot mood="think" size={96} />);

/** Let the MutationObserver callback run (it is a microtask). */
async function flush(): Promise<void> {
  await act(async () => {
    await Promise.resolve();
    await Promise.resolve();
  });
}

function finishTweens(): void {
  gsap.globalTimeline.time(gsap.globalTimeline.time() + 10);
}

type Spy = { mock: { calls: unknown[][] } };

/** Every element a tweener spy was called with, flattened. */
function tweened(spy: Spy): Element[] {
  return spy.mock.calls.flatMap(([targets]) => {
    const list = Array.isArray(targets) ? targets : [targets];
    return list.filter((item): item is Element => item instanceof Element);
  });
}

function callFor(spy: Spy, node: Element): unknown[] | undefined {
  return spy.mock.calls.find(([targets]) => (Array.isArray(targets) ? targets.includes(node) : targets === node));
}

function keysDeep(value: unknown, into = new Set<string>()): Set<string> {
  if (Array.isArray(value)) value.forEach((item) => keysDeep(item, into));
  else if (value && typeof value === "object" && Object.getPrototypeOf(value) === Object.prototype) {
    for (const [key, inner] of Object.entries(value)) {
      into.add(key);
      keysDeep(inner, into);
    }
  }
  return into;
}

const inline = (node: Element, prop: string): string => (node as HTMLElement).style.getPropertyValue(prop);

beforeEach(() => {
  installMotionStubs();
  setReducedMotion(false);
  gsap.globalTimeline.pause();
});

afterEach(() => {
  while (stops.length) stops.pop()!();
  gsap.globalTimeline.resume();
  cleanup();
  document.body.innerHTML = "";
  vi.restoreAllMocks();
});

describe("C1: present tiles hop inside the greet window only", () => {
  it("hops the first 8 tiles with a stagger, never tweens opacity, and ends at rest", () => {
    const grid = tileGrid(10);
    document.body.append(grid);
    const fromTo = vi.spyOn(gsap, "fromTo");
    const to = vi.spyOn(gsap, "to");
    startEngine({ startedAt: 100 });

    const tiles = Array.from(grid.querySelectorAll('[data-motion="tile"]'));
    expect(fromTo).not.toHaveBeenCalled();
    expect(tweened(to)).toEqual(tiles.slice(0, 8));
    tiles.slice(0, 8).forEach((tile, index) => {
      const vars = callFor(to, tile)![1] as { delay: number; keyframes: Array<{ y: number }> };
      expect(vars.keyframes.map((frame) => frame.y)).toEqual([-6, 0]);
      expect(vars.delay).toBeCloseTo(index * 0.05, 5);
    });
    for (const [, vars] of to.mock.calls) expect(keysDeep(vars).has("opacity")).toBe(false);

    finishTweens();
    for (const tile of tiles) {
      expect(inline(tile, "transform")).toBe("");
      expect((tile as HTMLElement).style.opacity).toBe("");
    }
  });

  it("does not hop when the module starts later than the greet window", () => {
    document.body.append(tileGrid(4));
    const to = vi.spyOn(gsap, "to");
    startEngine({ startedAt: 2501 });
    expect(to).not.toHaveBeenCalled();
  });
});

describe("C2: inserted tiles enter", () => {
  it("enters at most 8 inserted tiles with a 0.05 s stagger and leaves the 9th and 10th alone", async () => {
    render(<AppMotion />);
    const fromTo = vi.spyOn(gsap, "fromTo");
    const grid = tileGrid(10);
    document.body.append(grid);
    await flush();

    const tiles = Array.from(grid.querySelectorAll('[data-motion="tile"]'));
    expect(tweened(fromTo)).toEqual(tiles.slice(0, 8));
    tiles.slice(0, 8).forEach((tile, index) => {
      const [, from, to] = callFor(fromTo, tile)! as [unknown, Record<string, unknown>, Record<string, unknown>];
      expect(from).toMatchObject({ y: 24, scale: 0.96, opacity: 0 });
      expect(to).toMatchObject({ duration: 0.35, ease: "back.out(1.4)" });
      expect(to.delay as number).toBeCloseTo(index * 0.05, 5);
    });
    finishTweens();
    for (const tile of tiles) {
      expect(inline(tile, "transform")).toBe("");
      expect((tile as HTMLElement).style.opacity).toBe("");
    }
  });

  it("pops a single created tile alone, with no delay, and starts counting again for the next batch", async () => {
    render(<AppMotion />);
    const grid = tileGrid(3);
    document.body.append(grid);
    await flush();
    finishTweens();

    const fromTo = vi.spyOn(gsap, "fromTo");
    const created = document.createElement("li");
    created.innerHTML = `<div data-motion="tile"><a href="/c/new">New</a></div>`;
    grid.prepend(created);
    await flush();

    const tile = created.querySelector('[data-motion="tile"]')!;
    expect(tweened(fromTo)).toEqual([tile]);
    expect((callFor(fromTo, tile)![2] as { delay: number }).delay).toBe(0);
  });

  it("does not replay when a tile is removed and re-appended (reorder)", async () => {
    render(<AppMotion />);
    const grid = tileGrid(3);
    document.body.append(grid);
    await flush();
    finishTweens();

    const fromTo = vi.spyOn(gsap, "fromTo");
    const to = vi.spyOn(gsap, "to");
    const first = grid.firstElementChild!;
    first.remove();
    grid.append(first);
    await flush();
    expect(fromTo).not.toHaveBeenCalled();
    expect(to).not.toHaveBeenCalled();
  });
});

describe("C3: card rows", () => {
  it("never tweens painted rows", () => {
    document.body.append(rowList(6));
    const fromTo = vi.spyOn(gsap, "fromTo");
    const to = vi.spyOn(gsap, "to");
    startEngine({ startedAt: 100 });
    expect(fromTo).not.toHaveBeenCalled();
    expect(to).not.toHaveBeenCalled();
  });

  it("enters the first 8 inserted rows from y 16, never the li focus targets, and removing a row creates no tween", async () => {
    render(<AppMotion />);
    const fromTo = vi.spyOn(gsap, "fromTo");
    const to = vi.spyOn(gsap, "to");
    const list = rowList(10);
    document.body.append(list);
    await flush();

    const rows = Array.from(list.querySelectorAll('[data-motion="card-row"]'));
    expect(tweened(fromTo)).toEqual(rows.slice(0, 8));
    for (const row of rows.slice(0, 8)) {
      const [, from, vars] = callFor(fromTo, row)! as [unknown, Record<string, unknown>, Record<string, unknown>];
      expect(from).toMatchObject({ y: 16, opacity: 0 });
      expect(vars).toMatchObject({ duration: 0.3 });
    }
    for (const item of Array.from(list.querySelectorAll("li"))) {
      expect(tweened(fromTo)).not.toContain(item);
    }
    finishTweens();
    for (const row of rows) {
      expect(inline(row, "transform")).toBe("");
      expect((row as HTMLElement).style.opacity).toBe("");
    }

    fromTo.mockClear();
    to.mockClear();
    list.firstElementChild!.remove();
    await flush();
    expect(fromTo).not.toHaveBeenCalled();
    expect(to).not.toHaveBeenCalled();
  });
});

describe("C4: empty states", () => {
  const FAN_ANGLES = [-14, 12];

  it("spreads the tilted fan cards from rotation 0 to their own angle and restores the markup", async () => {
    render(<AppMotion />);
    const fromTo = vi.spyOn(gsap, "fromTo");
    const art = emptyArt(fanMarkup());
    document.body.append(art);
    await flush();

    const cards = Array.from(art.querySelectorAll("[data-fan-card]"));
    // The markup as React renders it, read from a copy that GSAP never touched.
    const pristine = emptyArt(fanMarkup());
    const original = Array.from(pristine.querySelectorAll("[data-fan-card]")).map((card) => [
      card.getAttribute("transform"),
      card.getAttribute("style"),
    ]);
    const tilted = cards.filter((card) => card.hasAttribute("transform"));
    expect(tweened(fromTo)).toEqual(tilted);
    tilted.forEach((card, index) => {
      const [, from, to] = callFor(fromTo, card)! as [unknown, Record<string, unknown>, Record<string, unknown>];
      expect(from).toMatchObject({ rotation: 0, svgOrigin: "96 72" });
      expect(to).toMatchObject({ rotation: FAN_ANGLES[index], duration: 0.45 });
      expect(keysDeep(to).has("opacity")).toBe(false);
    });

    finishTweens();
    cards.forEach((card, index) => {
      expect([card.getAttribute("transform"), card.getAttribute("style")]).toEqual(original[index]);
      expect(card.hasAttribute("data-svg-origin")).toBe(false);
    });
  });

  it("wiggles a mascot once (rotation -8, 8, 0), turning the drawing and not the wide wrapper", async () => {
    render(<AppMotion />);
    const to = vi.spyOn(gsap, "to");
    const fromTo = vi.spyOn(gsap, "fromTo");
    const art = emptyArt(mascotMarkup());
    document.body.append(art);
    await flush();

    const svg = art.querySelector("svg")!;
    expect(tweened(to)).toEqual([svg]);
    // The only fromTo calls are the happy expression's, and they target mascot parts, never the drawing or its box.
    expect(tweened(fromTo).every((node) => node.hasAttribute("data-mascot-part"))).toBe(true);
    const vars = callFor(to, svg)![1] as { keyframes: Array<{ rotation: number; duration: number }> };
    expect(vars.keyframes.map((frame) => frame.rotation)).toEqual([-8, 8, 0]);
    expect(vars.keyframes.reduce((sum, frame) => sum + frame.duration, 0)).toBeCloseTo(0.45, 5);
    expect(keysDeep(vars).has("opacity")).toBe(false);

    finishTweens();
    expect(inline(svg, "transform")).toBe("");
    expect(inline(art, "transform")).toBe("");
  });

  it("plays the happy expression once on the mascot after the wiggle and leaves every part at rest (M10)", async () => {
    render(<AppMotion />);
    const fromTo = vi.spyOn(gsap, "fromTo");
    const art = emptyArt(mascotMarkup());
    document.body.append(art);
    await flush();

    const part = (name: string) => art.querySelector<HTMLElement>(`[data-mascot-part="${name}"]`)!;
    const names = ["mouth-grin", "cheek-l", "cheek-r", "body"];
    expect(tweened(fromTo)).toEqual(names.map(part));
    for (const name of names) {
      const [, from, to] = callFor(fromTo, part(name))! as [unknown, Record<string, unknown>, { keyframes: Array<Record<string, unknown>>; repeat?: number; duration: number; delay: number }];
      expect(to.repeat ?? 0, name).toBe(0);
      expect(to.duration, name).toBeCloseTo(0.6, 5);
      // It starts when the 0.45 s wiggle is over.
      expect(to.delay, name).toBeCloseTo(0.45, 5);
      expect(typeof to.keyframes[to.keyframes.length - 1]!.clearProps, name).toBe("string");
      if (name === "mouth-grin") expect(from).toEqual({ opacity: 0 });
    }

    finishTweens();
    for (const name of names) {
      expect(part(name).getAttribute("style") ?? "", name).toBe("");
      expect(part(name).getAttribute("transform"), name).toBeNull();
    }

    // Played once: nothing new starts afterwards.
    const calls = fromTo.mock.calls.length;
    await flush();
    expect(fromTo.mock.calls.length).toBe(calls);
  });

  it("leaves an empty state with the card fan unchanged: no happy expression", async () => {
    render(<AppMotion />);
    const fromTo = vi.spyOn(gsap, "fromTo");
    document.body.append(emptyArt(fanMarkup()));
    await flush();
    expect(tweened(fromTo).some((node) => node.hasAttribute("data-mascot-part"))).toBe(false);
  });

  it("greets painted empty art inside the window and not after it", () => {
    document.body.append(emptyArt(mascotMarkup()));
    const to = vi.spyOn(gsap, "to");
    startEngine({ startedAt: 2501 });
    expect(to).not.toHaveBeenCalled();
    startEngine({ startedAt: 100 });
    expect(to).toHaveBeenCalledTimes(1);
  });
});

describe("reduced motion", () => {
  it("creates no tween for tiles, rows or empty art", async () => {
    setReducedMotion(true);
    render(<AppMotion />);
    const fromTo = vi.spyOn(gsap, "fromTo");
    const to = vi.spyOn(gsap, "to");
    document.body.append(tileGrid(3), rowList(3), emptyArt(fanMarkup()), emptyArt(mascotMarkup()));
    await flush();
    expect(fromTo).not.toHaveBeenCalled();
    expect(to).not.toHaveBeenCalled();
  });
});

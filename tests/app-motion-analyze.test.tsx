// @vitest-environment jsdom
import { act, cleanup, render } from "@testing-library/react";
import { gsap } from "gsap";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ANALYZE_RECIPES } from "@/features/motion/scenes/analyze";
import { observeScenes } from "@/features/motion/observe-scenes";
import { installMotionStubs, setReducedMotion } from "./helpers-motion";

/**
 * The Analyze scenes A1, A3, A4 and A5 (D-25, D-22, UI-SPEC Scene 8) against the real engine and real
 * GSAP in jsdom. The global timeline is paused so a started tween stays where it started until a test
 * jumps the clock. Layout does not exist in jsdom: word boxes come from mocked getClientRects.
 */

installMotionStubs();
const { default: AppMotion } = await import("@/features/motion/AppMotion");

const stops: Array<() => void> = [];

function start(extra: { startedAt?: number } = {}): void {
  stops.push(observeScenes({ root: document.body, tweener: gsap, recipes: ANALYZE_RECIPES, ...extra }));
}

async function flush(): Promise<void> {
  await act(async () => {
    await Promise.resolve();
    await Promise.resolve();
  });
}

function finishTweens(): void {
  gsap.globalTimeline.time(gsap.globalTimeline.time() + 10);
}

const REST_PROPS = ["transform", "opacity", "translate", "rotate", "scale"];

function expectAtRest(node: Element): void {
  for (const prop of REST_PROPS) {
    expect(["", "none"], `${prop} on ${node.outerHTML.slice(0, 40)}`).toContain((node as HTMLElement).style.getPropertyValue(prop));
  }
}

function targetsOf(spy: { mock: { calls: unknown[][] } }): Element[] {
  return spy.mock.calls.flatMap(([targets]) => {
    const list = Array.isArray(targets) ? targets : [targets];
    return list.filter((item): item is Element => item instanceof Element);
  });
}

/** The fromTo calls (and their tweens) that animate the A3 rects, as opposed to A2's panel and rows. */
function highlightCalls(spy: { mock: { calls: unknown[][]; results: Array<{ value: unknown }> } }) {
  const picked = spy.mock.calls
    .map((call, index) => ({ call, tween: spy.mock.results[index].value as gsap.core.Tween }))
    .filter(({ call }) => {
      const first = Array.isArray(call[0]) ? call[0][0] : call[0];
      return first instanceof Element && first.closest("[data-motion-overlay]") !== null;
    });
  return { calls: picked.map((entry) => entry.call), tweens: picked.map((entry) => entry.tween) };
}

type Box = { left: number; top: number; width: number; height: number };
const asRect = (box: Box): DOMRect =>
  ({ ...box, right: box.left + box.width, bottom: box.top + box.height, x: box.left, y: box.top }) as DOMRect;

const ORIGIN: Box = { left: 40, top: 100, width: 600, height: 400 };

/**
 * A result shaped like the Analyze view: the passage card with its relative wrapper (paragraph of
 * word buttons plus the empty overlay) and the Words card. `lines(i)` gives word i its line boxes.
 */
function resultFixture(words: number, lines: (index: number) => Box[]): HTMLElement {
  const result = document.createElement("div");
  result.setAttribute("data-motion", "result");
  const buttons = Array.from({ length: words }, (_, i) => `<button type="button" data-entry-id="${i}" data-start="${i * 6}" aria-pressed="false">word${i}</button> `);
  result.innerHTML = `
    <div data-motion="result-panel"><div class="relative">
      <p role="group">${buttons.join("")}</p>
      <div aria-hidden="true" data-motion-overlay="" class="pointer-events-none absolute inset-0 overflow-hidden"></div>
    </div></div>
    <div data-tour="words"><ul><li data-motion="word-row">row</li></ul></div>`;
  result.querySelector<HTMLElement>("[data-motion-overlay]")!.getBoundingClientRect = () => asRect(ORIGIN);
  result.querySelectorAll<HTMLElement>("button[data-entry-id]").forEach((button, i) => {
    const boxes = lines(i).map(asRect);
    button.getClientRects = () => boxes as unknown as DOMRectList;
  });
  return result;
}

/** Word i sits on one line box, 30 px wide, 24 per row of text; word 1 wraps over two line boxes. */
const wrappedLines = (i: number): Box[] =>
  i === 1
    ? [
        { left: 600, top: 130, width: 40, height: 20 },
        { left: 60, top: 154, width: 30, height: 20 },
      ]
    : [{ left: 60 + (i % 12) * 40, top: 130 + Math.floor(i / 12) * 24, width: 30, height: 20 }];

const overlayOf = (result: HTMLElement): HTMLElement => result.querySelector<HTMLElement>("[data-motion-overlay]")!;
const rectsOf = (result: HTMLElement): HTMLElement[] => Array.from(overlayOf(result).children) as HTMLElement[];

async function insert(result: HTMLElement): Promise<void> {
  document.body.append(result);
  await flush();
}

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

describe("A3 word highlight reveal", () => {
  it("adds one aria-hidden coral rect per line box for at most 24 words, wrapped words included", async () => {
    start();
    const result = resultFixture(40, wrappedLines);
    await insert(result);

    const rects = rectsOf(result);
    // 24 words, word 1 wraps over two line boxes.
    expect(rects).toHaveLength(25);
    for (const rect of rects) {
      expect(rect.getAttribute("aria-hidden")).toBe("true");
      expect(rect.className).toContain("bg-primary/20");
      expect(rect.className).toContain("rounded");
      expect(rect.parentElement).toBe(overlayOf(result));
    }
    // Positions are relative to the overlay (word 0: left 60 - 40, top 130 - 100).
    expect(rects[0].style.left).toBe("20px");
    expect(rects[0].style.top).toBe("30px");
    expect(rects[0].style.width).toBe("30px");
    // The wrapped word 1 yields two rects, one per line.
    expect(rects[1].style.left).toBe("560px");
    expect(rects[2].style.left).toBe("20px");
    expect(rects[2].style.top).toBe("54px");
  });

  it("skips words that are off screen or have no box, and still takes up to 24 visible ones", async () => {
    start();
    const result = resultFixture(40, (i) => {
      if (i < 3) return [{ left: 60, top: 2000, width: 30, height: 20 }]; // below the fold
      if (i < 5) return []; // not rendered
      return [{ left: 60 + (i % 10) * 40, top: 130, width: 30, height: 20 }];
    });
    await insert(result);
    expect(rectsOf(result)).toHaveLength(24);
  });

  it("reads every box before it writes anything", async () => {
    start();
    const order: string[] = [];
    const result = resultFixture(30, wrappedLines);
    result.querySelectorAll<HTMLElement>("button[data-entry-id]").forEach((button) => {
      const read = button.getClientRects;
      button.getClientRects = () => {
        order.push(overlayOf(result).childElementCount === 0 ? "read-before-write" : "read-after-write");
        return read.call(button);
      };
    });
    await insert(result);
    expect(order.length).toBeGreaterThan(0);
    expect(new Set(order)).toEqual(new Set(["read-before-write"]));
  });

  it("is over within 1.4 s even when words wrap into many line boxes, and grows then fades each rect", async () => {
    const fromTo = vi.spyOn(gsap, "fromTo");
    start();
    const started = gsap.globalTimeline.time();
    const many = (i: number): Box[] => [
      { left: 60, top: 130 + i * 50, width: 30, height: 20 },
      { left: 60, top: 154 + i * 50, width: 30, height: 20 },
    ];
    const result = resultFixture(30, (i) => many(i % 6));
    await insert(result);

    const rects = rectsOf(result);
    expect(rects.length).toBeGreaterThan(25);
    const { calls, tweens } = highlightCalls(fromTo);
    expect(tweens).toHaveLength(2);
    for (const tween of tweens) expect(tween.endTime() - started).toBeLessThanOrEqual(1.4 + 1e-9);

    const [grow, fade] = calls;
    expect(grow[1]).toMatchObject({ scaleX: 0, transformOrigin: "left center" });
    expect(grow[2]).toMatchObject({ scaleX: 1, duration: 0.2 });
    expect(fade[2]).toMatchObject({ opacity: 0, duration: 0.35, delay: 0.2 });
    expect(targetsOf({ mock: { calls } }).every((node) => rects.includes(node as HTMLElement))).toBe(true);
  });

  it("keeps the 0.035 s stagger for a normal passage", async () => {
    const fromTo = vi.spyOn(gsap, "fromTo");
    start();
    await insert(resultFixture(30, wrappedLines));
    expect(highlightCalls(fromTo).calls[0][2]).toMatchObject({ stagger: 0.035 });
  });

  it("removes every rect once the scene has completed", async () => {
    start();
    const result = resultFixture(30, wrappedLines);
    await insert(result);
    expect(rectsOf(result).length).toBeGreaterThan(0);
    finishTweens();
    expect(rectsOf(result)).toHaveLength(0);
  });

  const cancellers: Array<[string, () => void]> = [
    ["pointerdown", () => document.dispatchEvent(new Event("pointerdown", { bubbles: true }))],
    ["keydown", () => document.dispatchEvent(new KeyboardEvent("keydown", { key: "a", bubbles: true }))],
    ["scroll", () => document.body.dispatchEvent(new Event("scroll"))],
    ["resize", () => window.dispatchEvent(new Event("resize"))],
    ["visibilitychange", () => document.dispatchEvent(new Event("visibilitychange"))],
  ];
  it.each(cancellers)("empties the overlay at once on %s", async (_name, fire) => {
    start();
    const result = resultFixture(30, wrappedLines);
    await insert(result);
    expect(rectsOf(result).length).toBeGreaterThan(0);
    fire();
    expect(rectsOf(result)).toHaveLength(0);
  });

  it("stops listening after the scene: a later scroll does nothing to the next result", async () => {
    start();
    const first = resultFixture(30, wrappedLines);
    await insert(first);
    finishTweens();
    const removed = vi.spyOn(document, "removeEventListener");
    const second = resultFixture(30, wrappedLines);
    await insert(second);
    // The second scene adds its own listeners; the first scene's were removed when it ended.
    document.body.dispatchEvent(new Event("scroll"));
    expect(rectsOf(second)).toHaveLength(0);
    expect(removed).toHaveBeenCalled();
  });

  it("never sets a style or class on a word button or the paragraph, and never changes the text", async () => {
    start();
    const result = resultFixture(30, wrappedLines);
    const paragraph = result.querySelector("p")!;
    const before = paragraph.outerHTML;
    await insert(result);
    expect(paragraph.outerHTML).toBe(before);
    finishTweens();
    expect(paragraph.outerHTML).toBe(before);
    for (const button of Array.from(paragraph.querySelectorAll("button"))) {
      expect(button.hasAttribute("style")).toBe(false);
      expect(button.hasAttribute("class")).toBe(false);
    }
  });

  it("draws nothing while the document is hidden", async () => {
    start();
    Object.defineProperty(document, "hidden", { configurable: true, get: () => true });
    try {
      const result = resultFixture(30, wrappedLines);
      await insert(result);
      expect(rectsOf(result)).toHaveLength(0);
    } finally {
      Reflect.deleteProperty(document, "hidden");
    }
  });

  it("appends no rect and creates no tween under reduced motion", async () => {
    setReducedMotion(true);
    render(<AppMotion />);
    const fromTo = vi.spyOn(gsap, "fromTo");
    const result = resultFixture(30, wrappedLines);
    await insert(result);
    expect(rectsOf(result)).toHaveLength(0);
    expect(fromTo).not.toHaveBeenCalled();
  });
});

describe("A1 idle bubbles", () => {
  const cluster = (): HTMLElement => {
    const wrapper = document.createElement("div");
    wrapper.innerHTML = `
      <div data-tour="input"><textarea></textarea><button type="button">Scan</button></div>
      <div aria-hidden="true" data-motion="analyze-art"><div>a</div><div>b</div><div>c</div></div>`;
    return wrapper;
  };

  it("pops the bubbles of a cluster already on the page inside the greet window, and nothing else", async () => {
    const wrapper = cluster();
    document.body.append(wrapper);
    const fromTo = vi.spyOn(gsap, "fromTo");
    start({ startedAt: 100 });
    const bubbles = Array.from(wrapper.querySelector("[data-motion=analyze-art]")!.children);
    expect(targetsOf(fromTo)).toEqual(bubbles);
    const [, from, to] = fromTo.mock.calls[0];
    expect(from).toMatchObject({ scale: 0.8 });
    expect(to).toMatchObject({ scale: 1, duration: 0.4, ease: "back.out(2)", stagger: 0.08 });
    finishTweens();
    for (const bubble of bubbles) expectAtRest(bubble);
    expectAtRest(wrapper.querySelector("[data-tour=input]")!);
  });

  it("does nothing for a cluster already on the page once the greet window has passed", () => {
    document.body.append(cluster());
    const fromTo = vi.spyOn(gsap, "fromTo");
    start({ startedAt: 2501 });
    expect(fromTo).not.toHaveBeenCalled();
  });

  it("still pops a cluster that is inserted after the greet window", async () => {
    start({ startedAt: 2501 });
    const fromTo = vi.spyOn(gsap, "fromTo");
    const wrapper = cluster();
    await insert(wrapper);
    expect(targetsOf(fromTo)).toEqual(Array.from(wrapper.querySelector("[data-motion=analyze-art]")!.children));
    finishTweens();
    for (const bubble of targetsOf(fromTo)) expectAtRest(bubble);
  });
});

describe("A4 row check", () => {
  const rows = (): { host: HTMLElement; rowButton: HTMLButtonElement; check: Element; passageWord: HTMLButtonElement } => {
    const host = document.createElement("div");
    host.innerHTML = `
      <div data-motion="result-panel"><p><button type="button" data-entry-id="0" aria-pressed="false">word0</button></p></div>
      <ul><li data-motion="word-row"><button type="button" aria-pressed="false"><svg aria-hidden="true" data-motion="row-check"></svg><span>word0</span></button></li></ul>`;
    document.body.append(host);
    return {
      host,
      rowButton: host.querySelector<HTMLButtonElement>("li button")!,
      check: host.querySelector("[data-motion=row-check]")!,
      passageWord: host.querySelector<HTMLButtonElement>("p button")!,
    };
  };

  it("pops the check when the row button becomes pressed, and ends at rest", async () => {
    const { rowButton, check } = rows();
    start({ startedAt: 2501 });
    const fromTo = vi.spyOn(gsap, "fromTo");
    rowButton.setAttribute("aria-pressed", "true");
    await flush();
    expect(targetsOf(fromTo)).toEqual([check]);
    const [, from, to] = fromTo.mock.calls[0];
    expect(from).toMatchObject({ scale: 0.5 });
    expect(to).toMatchObject({ scale: 1, duration: 0.25, ease: "back.out(3)" });
    finishTweens();
    expectAtRest(check);
  });

  it("does nothing when the row is deselected", async () => {
    const { rowButton } = rows();
    rowButton.setAttribute("aria-pressed", "true");
    start({ startedAt: 2501 });
    const fromTo = vi.spyOn(gsap, "fromTo");
    rowButton.setAttribute("aria-pressed", "false");
    await flush();
    expect(fromTo).not.toHaveBeenCalled();
  });

  it("does nothing extra for a passage word, whatever its state", async () => {
    const { passageWord } = rows();
    start({ startedAt: 2501 });
    const fromTo = vi.spyOn(gsap, "fromTo");
    passageWord.setAttribute("aria-pressed", "true");
    await flush();
    passageWord.setAttribute("aria-pressed", "false");
    await flush();
    expect(fromTo).not.toHaveBeenCalled();
  });
});

describe("A5 save check", () => {
  it("pops the inserted check from scale 0.3 and rotation -30 and never moves the status text", async () => {
    start({ startedAt: 2501 });
    const fromTo = vi.spyOn(gsap, "fromTo");
    const bar = document.createElement("div");
    bar.innerHTML = `<div class="flex"><div role="status"><p>Saved 2 words</p></div><svg aria-hidden="true" data-motion="save-check"></svg></div>`;
    await insert(bar);

    const check = bar.querySelector("[data-motion=save-check]")!;
    expect(targetsOf(fromTo)).toEqual([check]);
    const [, from, to] = fromTo.mock.calls[0];
    expect(from).toMatchObject({ scale: 0.3, rotation: -30 });
    expect(to).toMatchObject({ scale: 1, rotation: 0, duration: 0.3, ease: "back.out(3)" });
    const status = bar.querySelector("[role=status]")!;
    expect(targetsOf(fromTo)).not.toContain(status);
    expect(targetsOf(fromTo)).not.toContain(status.firstElementChild);
    finishTweens();
    expectAtRest(check);
    expectAtRest(status);
  });
});

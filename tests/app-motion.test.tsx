// @vitest-environment jsdom
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { act, cleanup, render } from "@testing-library/react";
import { gsap } from "gsap";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { installMotionStubs, setReducedMotion } from "./helpers-motion";

// These cases insert plain DOM to stand for what React renders on a client navigation;
// hydration safety (isReactOwned) has its own test in app-motion-hydration.test.tsx.
vi.mock("@/features/motion/observe-scenes", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/features/motion/observe-scenes")>()),
  isReactOwned: () => true,
}));

/**
 * AppMotion end to end (D-25, UI-SPEC Scene 8): real GSAP in jsdom, a result fixture that has the
 * shape of the Analyze result view (hooks from plan 06-19), and the engine's own bookkeeping.
 */

// Import the motion module only after the matchMedia stub exists (ScrollTrigger-free, but the
// gsap.matchMedia call reads window.matchMedia as soon as the component mounts).
installMotionStubs();
const { default: AppMotion } = await import("@/features/motion/AppMotion");

const REST_PROPS = ["transform", "opacity", "translate", "rotate", "scale"];

/** The Analyze result: passage card, Words card (the tour's data-tour hook) with `rows` word rows. */
function resultFixture(rows = 14): HTMLElement {
  const result = document.createElement("div");
  result.setAttribute("data-motion", "result");
  const items = Array.from({ length: rows }, (_, i) => `<li data-motion="word-row"><button type="button" aria-pressed="false">word ${i}</button></li>`);
  result.innerHTML = `
    <h2>Result</h2>
    <div data-motion="result-panel"><p>Passage</p><div aria-hidden="true" data-motion-overlay=""></div></div>
    <div data-tour="words"><h3>Words</h3><ul>${items.join("")}</ul></div>
    <button type="button">Scan new text</button>`;
  return result;
}

/** Let the MutationObserver callback run (it is a microtask). */
async function flush(): Promise<void> {
  await act(async () => {
    await Promise.resolve();
    await Promise.resolve();
  });
}

/** Jump GSAP's clock past every tween. */
function finishTweens(): void {
  gsap.globalTimeline.time(gsap.globalTimeline.time() + 10);
}

function inline(element: Element, prop: string): string {
  return (element as HTMLElement).style.getPropertyValue(prop);
}

/** Targets of every fromTo call so far, flattened to elements. */
function tweened(spy: { mock: { calls: unknown[][] } }): Element[] {
  return spy.mock.calls.flatMap(([targets]) => {
    const list = Array.isArray(targets) ? targets : [targets];
    return list.filter((item): item is Element => item instanceof Element);
  });
}

let constructed = 0;
let disconnected = 0;
const RealObserver = globalThis.MutationObserver;

class CountingObserver extends RealObserver {
  constructor(callback: MutationCallback) {
    super(callback);
    constructed += 1;
  }
  disconnect(): void {
    disconnected += 1;
    super.disconnect();
  }
}

beforeEach(() => {
  installMotionStubs();
  setReducedMotion(false);
  constructed = 0;
  disconnected = 0;
  globalThis.MutationObserver = CountingObserver;
});

afterEach(() => {
  gsap.globalTimeline.resume();
  cleanup();
  document.body.innerHTML = "";
  globalThis.MutationObserver = RealObserver;
  vi.restoreAllMocks();
});

describe("AppMotion (A2 result entrance)", () => {
  it("renders nothing", () => {
    const { container } = render(<AppMotion />);
    expect(container.innerHTML).toBe("");
  });

  it("tweens the passage card and exactly the first 12 word rows after a result is inserted, never the Words card", async () => {
    render(<AppMotion />);
    const fromTo = vi.spyOn(gsap, "fromTo");
    const result = resultFixture(14);
    document.body.append(result);
    await flush();

    const panel = result.querySelector('[data-motion="result-panel"]')!;
    const rows = Array.from(result.querySelectorAll('[data-motion="word-row"]'));
    const wordsCard = result.querySelector('[data-tour="words"]')!;

    const touched = tweened(fromTo);
    expect(touched).toContain(panel);
    expect(touched.filter((node) => rows.includes(node))).toEqual(rows.slice(0, 12));
    for (const node of touched) {
      expect([panel, ...rows]).toContain(node);
    }
    expect(touched).not.toContain(wordsCard);
    expect(touched).not.toContain(result);

    const panelCall = fromTo.mock.calls.find(([targets]) => targets === panel || (Array.isArray(targets) && targets[0] === panel));
    expect(panelCall).toBeDefined();
    expect(panelCall![1]).toMatchObject({ y: 24, opacity: 0 });
    expect(panelCall![2]).toMatchObject({ duration: 0.4, ease: "power2.out" });

    const rowCall = fromTo.mock.calls.find(([targets]) => Array.isArray(targets) && targets[0] === rows[0]);
    expect(rowCall![1]).toMatchObject({ y: 12, opacity: 0 });
    expect(rowCall![2]).toMatchObject({ duration: 0.25, stagger: 0.03 });
  });

  it("starts the entrance from y 24 / opacity 0 before the next paint", async () => {
    gsap.globalTimeline.pause();
    render(<AppMotion />);
    const result = resultFixture(3);
    document.body.append(result);
    await flush();
    const panel = result.querySelector<HTMLElement>('[data-motion="result-panel"]')!;
    expect(panel.style.opacity).toBe("0");
    expect(inline(panel, "transform")).toContain("24px");
  });

  it("leaves every touched element with no inline transform or opacity once the tweens are done", async () => {
    render(<AppMotion />);
    const fromTo = vi.spyOn(gsap, "fromTo");
    const result = resultFixture(14);
    document.body.append(result);
    await flush();
    const touched = tweened(fromTo);
    expect(touched.length).toBe(13);

    finishTweens();

    for (const node of touched) {
      for (const prop of REST_PROPS) {
        const value = inline(node, prop);
        expect(["", "none"], `${prop} on ${node.outerHTML.slice(0, 40)}`).toContain(value);
      }
      expect((node as HTMLElement).style.opacity).toBe("");
    }
  });

  it("does not replay when a seen node is moved or re-appended", async () => {
    render(<AppMotion />);
    const result = resultFixture(4);
    document.body.append(result);
    await flush();
    finishTweens();

    const fromTo = vi.spyOn(gsap, "fromTo");
    document.body.append(result);
    await flush();
    expect(fromTo).not.toHaveBeenCalled();
  });

  it("creates no observer and no tween under reduced motion", async () => {
    setReducedMotion(true);
    render(<AppMotion />);
    expect(constructed).toBe(0);
    const fromTo = vi.spyOn(gsap, "fromTo");
    document.body.append(resultFixture(14));
    await flush();
    expect(fromTo).not.toHaveBeenCalled();
  });

  it("disconnects the observer when reduced motion is switched on live, and rebuilds when it is switched off", async () => {
    render(<AppMotion />);
    expect(constructed).toBe(1);
    expect(disconnected).toBe(0);

    // gsap.matchMedia ignores two changes less than 2ms apart (creation counts as one).
    await new Promise((resolve) => setTimeout(resolve, 10));
    act(() => setReducedMotion(true));
    expect(disconnected).toBe(1);

    const fromTo = vi.spyOn(gsap, "fromTo");
    document.body.append(resultFixture(2));
    await flush();
    expect(fromTo).not.toHaveBeenCalled();

    // gsap.matchMedia ignores two changes less than 2ms apart.
    await new Promise((resolve) => setTimeout(resolve, 10));
    act(() => setReducedMotion(false));
    expect(constructed).toBe(2);
  });

  it("disconnects the observer and removes its listeners on unmount", () => {
    const added = vi.spyOn(document, "addEventListener");
    const removed = vi.spyOn(document, "removeEventListener");
    const { unmount } = render(<AppMotion />);
    const listened = added.mock.calls.filter(([type]) => type === "pointerdown" || type === "keydown");
    expect(listened.map(([type]) => type).sort()).toEqual(["keydown", "pointerdown"]);

    unmount();
    expect(disconnected).toBe(1);
    for (const [type, handler, options] of listened) {
      expect(removed).toHaveBeenCalledWith(type, handler, options);
    }
  });
});

describe("motion folder guards (D-25)", () => {
  const MOTION_DIR = join(process.cwd(), "src", "features", "motion");

  function walk(dir: string): string[] {
    return readdirSync(dir).flatMap((name) => {
      const path = join(dir, name);
      return statSync(path).isDirectory() ? walk(path) : /\.(ts|tsx)$/.test(name) ? [path] : [];
    });
  }

  it("imports no ScrollTrigger anywhere under src/features/motion", () => {
    for (const file of walk(MOTION_DIR)) {
      const source = readFileSync(file, "utf8");
      expect(source, file).not.toMatch(/gsap\/ScrollTrigger|ScrollTrigger\s*(,|\))|import[^;]*ScrollTrigger/);
    }
  });

  it("imports gsap in no scene recipe and not in the engine", () => {
    const files = walk(join(MOTION_DIR, "scenes")).concat(join(MOTION_DIR, "observe-scenes.ts"));
    expect(files.length).toBeGreaterThan(1);
    for (const file of files) {
      const source = readFileSync(file, "utf8");
      expect(source, file).not.toMatch(/from\s+["']gsap|@gsap\/react|import\(\s*["']gsap/);
    }
  });
});

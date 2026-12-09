// @vitest-environment jsdom
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { gsap } from "gsap";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ANALYZE_RECIPES } from "@/features/motion/scenes/analyze";
import { observeScenes, type SceneApi, type SceneRecipe } from "@/features/motion/observe-scenes";
import { installMotionStubs } from "./helpers-motion";

/**
 * The ten safety rules of UI-SPEC Scene 8, driven against the engine with fixture recipes and
 * real GSAP. A failing case names the violated rule. The global GSAP timeline is paused in most
 * cases so that a tween that has started stays where it started until the test decides otherwise.
 */

installMotionStubs();

const stops: Array<() => void> = [];

function start(
  recipes: readonly SceneRecipe[],
  extra: { startedAt?: number; interactedBefore?: boolean } = {},
): () => void {
  const stop = observeScenes({ root: document.body, tweener: gsap, recipes, ...extra });
  stops.push(stop);
  return stop;
}

const probe = (fn: (node: HTMLElement, api: SceneApi) => void, hook = "probe"): SceneRecipe => ({
  id: hook,
  hook,
  inserted: fn,
});

function hooked(html: string, hook = "probe"): HTMLElement {
  const node = document.createElement("div");
  node.setAttribute("data-motion", hook);
  node.innerHTML = html;
  return node;
}

/** Let the MutationObserver callback run (a microtask). */
async function flush(): Promise<void> {
  await Promise.resolve();
  await Promise.resolve();
}

function finishTweens(): void {
  gsap.globalTimeline.time(gsap.globalTimeline.time() + 10);
}

/** Every element a tweener spy was called with, flattened. */
function targetsOf(spy: { mock: { calls: unknown[][] } }): Element[] {
  return spy.mock.calls.flatMap(([targets]) => {
    const list = Array.isArray(targets) ? targets : [targets];
    return list.filter((item): item is Element => item instanceof Element);
  });
}

const FORBIDDEN = ["autoAlpha", "visibility", "display", "width", "height", "filter", "pointerEvents"];

function keysDeep(value: unknown, into = new Set<string>()): Set<string> {
  if (Array.isArray(value)) value.forEach((item) => keysDeep(item, into));
  else if (value && typeof value === "object" && !(value instanceof Element) && Object.getPrototypeOf(value) === Object.prototype) {
    for (const [key, inner] of Object.entries(value)) {
      into.add(key);
      keysDeep(inner, into);
    }
  }
  return into;
}

beforeEach(() => {
  installMotionStubs();
  gsap.globalTimeline.pause();
});

afterEach(() => {
  while (stops.length) stops.pop()!();
  gsap.globalTimeline.resume();
  vi.useRealTimers();
  vi.restoreAllMocks();
  delete (document as { hidden?: boolean }).hidden;
  document.body.innerHTML = "";
});

describe("rule 2: present content is never faded or offset", () => {
  const greeter: SceneRecipe = {
    id: "greet",
    hook: "probe",
    present: (node, api) =>
      api.greet(node, { opacity: 0, keyframes: [{ y: -6, duration: 0.2 }, { y: 0, duration: 0.2 }] }),
  };

  it("(a) gives a node already in the DOM no opacity tween and only a greet that ends at rest", () => {
    const node = hooked("<p>painted</p>");
    document.body.append(node);
    const fromTo = vi.spyOn(gsap, "fromTo");
    const to = vi.spyOn(gsap, "to");
    start([greeter], { startedAt: 100 });

    expect(fromTo).not.toHaveBeenCalled();
    expect(to).toHaveBeenCalledTimes(1);
    expect(keysDeep(to.mock.calls[0]![1]).has("opacity")).toBe(false);
    expect(node.style.opacity).toBe("");
    finishTweens();
    expect(node.style.getPropertyValue("transform")).toBe("");
  });

  it("(a) gives no greet at all beyond 2500 ms after navigation", () => {
    document.body.append(hooked("<p>painted</p>"));
    const to = vi.spyOn(gsap, "to");
    start([greeter], { startedAt: 2501 });
    expect(to).not.toHaveBeenCalled();
  });

  it("(a) gives no greet at all once the learner has interacted", () => {
    document.body.append(hooked("<p>painted</p>"));
    const to = vi.spyOn(gsap, "to");
    start([greeter], { startedAt: 100, interactedBefore: true });
    expect(to).not.toHaveBeenCalled();
  });
});

describe("rules 1 and 7: transforms and opacity only", () => {
  it("(b) ends an inserted node with no inline transform or opacity", async () => {
    start(ANALYZE_RECIPES);
    const result = hooked(
      `<div data-motion="result-panel"><p>x</p></div><div data-tour="words"><ul><li data-motion="word-row">a</li><li data-motion="word-row">b</li></ul></div>`,
      "result",
    );
    document.body.append(result);
    await flush();
    const panel = result.querySelector<HTMLElement>('[data-motion="result-panel"]')!;
    expect(panel.style.opacity).toBe("0");

    finishTweens();
    for (const node of [panel, ...Array.from(result.querySelectorAll<HTMLElement>('[data-motion="word-row"]'))]) {
      expect(node.style.opacity).toBe("");
      expect(node.style.getPropertyValue("transform")).toBe("");
    }
  });

  it("(c) never passes autoAlpha, visibility, display, size, filter or pointer-events to the tweener", async () => {
    const calls = [vi.spyOn(gsap, "fromTo"), vi.spyOn(gsap, "to"), vi.spyOn(gsap, "set")];
    const rude = {
      autoAlpha: 0,
      visibility: "hidden",
      display: "none",
      width: 5,
      height: 5,
      filter: "blur(2px)",
      pointerEvents: "none",
    };
    start([
      probe((node, api) => {
        const [a, b, c] = Array.from(node.querySelectorAll("span"));
        api.enter(a, { y: 10, opacity: 0, ...rude }, { autoAlpha: 1, duration: 0.2 });
        api.greet(b, { ...rude, keyframes: [{ y: -4, ...rude }, { y: 0 }] });
        api.decorate(c, { opacity: 0, ...rude }, { opacity: 1, ...rude, duration: 0.2 });
      }),
    ]);
    document.body.append(hooked("<span>a</span><span>b</span><span aria-hidden='true'>c</span>"));
    await flush();

    let seenCalls = 0;
    for (const spy of calls) {
      for (const args of spy.mock.calls) {
        seenCalls += 1;
        const keys = keysDeep(args.slice(1));
        for (const forbidden of FORBIDDEN) expect(keys.has(forbidden), `${forbidden} reached the tweener`).toBe(false);
      }
    }
    expect(seenCalls).toBeGreaterThanOrEqual(3);
  });

  it("(c) has no forbidden property in any recipe or in AppMotion (static scan)", () => {
    const motion = join(process.cwd(), "src", "features", "motion");
    const walk = (dir: string): string[] =>
      readdirSync(dir).flatMap((name) => {
        const path = join(dir, name);
        return statSync(path).isDirectory() ? walk(path) : /\.(ts|tsx)$/.test(name) ? [path] : [];
      });
    // The engine's own deny list names the keys on purpose; recipes and roots must never use them.
    const files = walk(motion).filter((file) => !file.endsWith("observe-scenes.ts"));
    expect(files.length).toBeGreaterThan(1);
    const pattern = new RegExp(`\\b(${FORBIDDEN.join("|")})\\s*:`);
    for (const file of files) expect(readFileSync(file, "utf8"), file).not.toMatch(pattern);
  });
});

describe("rule 4 and 5: protected nodes are never tween targets", () => {
  it("(d) drops fields, focus targets, live regions, dialogs, menus, shell and tour nodes but lets plain descendants move", async () => {
    const fromTo = vi.spyOn(gsap, "fromTo");
    start([
      probe((node, api) => {
        api.enter(node.querySelectorAll("[data-t]"), { y: 8, opacity: 0 }, { duration: 0.2 });
      }),
    ]);
    const box = hooked(`
      <input data-t="input" />
      <textarea data-t="textarea"></textarea>
      <select data-t="select"><option>a</option></select>
      <button role="combobox" data-t="combobox">x</button>
      <div role="listbox" data-t="listbox">x</div>
      <h2 data-t="heading" tabindex="-1">h</h2>
      <ul><li data-t="li" tabindex="-1">x</li></ul>
      <div data-t="status-parent"><p role="status">s</p></div>
      <div data-t="alert-parent"><p role="alert">a</p></div>
      <div data-t="live-parent"><p aria-live="polite">l</p></div>
      <p data-t="status-self" role="status">s</p>
      <div role="dialog"><span data-t="in-dialog">d</span></div>
      <div role="alertdialog"><span data-t="in-alertdialog">d</span></div>
      <div role="menu"><span data-t="in-menu">m</span></div>
      <header><span data-t="in-header">h</span></header>
      <nav aria-label="Main"><span data-t="in-nav">n</span></nav>
      <div data-t="tour-self" data-tour="words">t</div>
      <div data-t="tour-parent"><button data-tour="save">s</button></div>
      <div data-tour="input"><span data-t="tour-child">c</span></div>
      <div data-t="plain"><button>b</button></div>`);
    document.body.append(box);
    await flush();

    const touched = targetsOf(fromTo).map((node) => node.getAttribute("data-t"));
    expect(touched.sort()).toEqual(["plain", "tour-child"].sort());
  });

  it("(d) decides at tween time, not at insertion time", async () => {
    const fromTo = vi.spyOn(gsap, "fromTo");
    let later: HTMLElement | null = null;
    start([
      probe((node, api) => {
        later = node.querySelector<HTMLElement>("[data-t]");
        // The node becomes a live region after the recipe was queued but before it tweens.
        later!.setAttribute("aria-live", "polite");
        api.enter(later, { y: 8, opacity: 0 }, { duration: 0.2 });
      }),
    ]);
    document.body.append(hooked(`<p data-t="x">x</p>`));
    await flush();
    expect(fromTo).not.toHaveBeenCalled();
  });
});

describe("rule 5: the tour", () => {
  it("(e) creates no tween while the cut-out exists and finishes running ones when it appears", async () => {
    const fromTo = vi.spyOn(gsap, "fromTo");
    start([probe((node, api) => api.enter(node.querySelector("p"), { y: 8, opacity: 0 }, { duration: 0.3 }))]);

    const first = hooked("<p>one</p>");
    document.body.append(first);
    await flush();
    const firstP = first.querySelector("p")!;
    expect(firstP.style.opacity).toBe("0");

    const cutout = document.createElement("div");
    cutout.setAttribute("data-tour-cutout", "");
    document.body.append(cutout);
    await flush();
    expect(firstP.style.opacity).toBe("");
    expect(firstP.style.getPropertyValue("transform")).toBe("");

    fromTo.mockClear();
    const second = hooked("<p>two</p>");
    document.body.append(second);
    await flush();
    expect(fromTo).not.toHaveBeenCalled();
    expect(second.querySelector("p")!.style.opacity).toBe("");

    // Nodes skipped during the tour never replay afterwards.
    cutout.remove();
    document.body.append(second);
    await flush();
    expect(fromTo).not.toHaveBeenCalled();
  });
});

describe("rule 6: the learner wins", () => {
  async function running() {
    start([probe((node, api) => api.enter(node.querySelector("p"), { y: 8, opacity: 0 }, { duration: 0.3 }))]);
    const node = hooked("<input /><p>x</p>");
    document.body.append(node);
    await flush();
    const paragraph = node.querySelector("p")!;
    expect(paragraph.style.opacity).toBe("0");
    return { node, paragraph, input: node.querySelector("input")! };
  }

  it("(f) a cancelable keydown is not default-prevented, keeps propagating and finishes the tween", async () => {
    const { paragraph, input } = await running();
    const bubbled = vi.fn();
    window.addEventListener("keydown", bubbled);
    const event = new KeyboardEvent("keydown", { key: "a", bubbles: true, cancelable: true });
    const notPrevented = input.dispatchEvent(event);
    window.removeEventListener("keydown", bubbled);

    expect(notPrevented).toBe(true);
    expect(event.defaultPrevented).toBe(false);
    expect(bubbled).toHaveBeenCalledTimes(1);
    expect(paragraph.style.opacity).toBe("");
  });

  it("(f) a pointerdown is not default-prevented, keeps propagating and finishes the tween", async () => {
    const { paragraph, node } = await running();
    const bubbled = vi.fn();
    document.body.addEventListener("pointerdown", bubbled);
    const event = new Event("pointerdown", { bubbles: true, cancelable: true });
    const notPrevented = node.dispatchEvent(event);

    expect(notPrevented).toBe(true);
    expect(event.defaultPrevented).toBe(false);
    expect(bubbled).toHaveBeenCalledTimes(1);
    expect(paragraph.style.opacity).toBe("");
  });
});

describe("rule 3: fail-safes", () => {
  it("(g) runs no entrance while the document is hidden", async () => {
    Object.defineProperty(document, "hidden", { configurable: true, get: () => true });
    const fromTo = vi.spyOn(gsap, "fromTo");
    start([probe((node, api) => api.enter(node.querySelector("p"), { y: 8, opacity: 0 }, { duration: 0.3 }))]);
    const node = hooked("<p>x</p>");
    document.body.append(node);
    await flush();
    expect(fromTo).not.toHaveBeenCalled();
    expect(node.querySelector("p")!.style.opacity).toBe("");
  });

  it("(h) forces a stalled opacity entrance to its end 500 ms after its due end", async () => {
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
    start([probe((node, api) => api.enter(node.querySelector("p"), { y: 8, opacity: 0 }, { duration: 0.3 }))]);
    const node = hooked("<p>x</p>");
    document.body.append(node);
    await flush();
    const paragraph = node.querySelector("p")!;
    // The clock is paused, so the tween is stalled at its start.
    expect(paragraph.style.opacity).toBe("0");

    vi.advanceTimersByTime(300 + 499);
    expect(paragraph.style.opacity).toBe("0");
    vi.advanceTimersByTime(2);
    expect(paragraph.style.opacity).toBe("");
    expect(paragraph.style.getPropertyValue("transform")).toBe("");
  });

  it("(i) lets the next recipe run after one throws", async () => {
    const fromTo = vi.spyOn(gsap, "fromTo");
    start([
      probe(() => {
        throw new Error("recipe bug");
      }),
      probe((node, api) => api.enter(node.querySelector("p"), { y: 8, opacity: 0 }, { duration: 0.3 })),
    ]);
    document.body.append(hooked("<p>x</p>"));
    await flush();
    expect(fromTo).toHaveBeenCalledTimes(1);
  });
});

describe("rule 7: seen nodes never replay", () => {
  it("(j) does not replay a seen node that is removed and appended again", async () => {
    const fromTo = vi.spyOn(gsap, "fromTo");
    start([probe((node, api) => api.enter(node.querySelector("p"), { y: 8, opacity: 0 }, { duration: 0.3 }))]);
    const node = hooked("<p>x</p>");
    document.body.append(node);
    await flush();
    expect(fromTo).toHaveBeenCalledTimes(1);

    node.remove();
    document.body.append(node);
    await flush();
    expect(fromTo).toHaveBeenCalledTimes(1);
  });
});

describe("rule 9: bounded motion", () => {
  it("(k) tweens at most 40 content nodes and 60 nodes in total, however many are inserted", async () => {
    const fromTo = vi.spyOn(gsap, "fromTo");
    start([
      probe((node, api) => {
        for (const row of Array.from(node.querySelectorAll("li"))) api.enter(row, { y: 12, opacity: 0 }, { duration: 0.25 });
        for (const dot of Array.from(node.querySelectorAll("i"))) api.decorate(dot, { scale: 0 }, { scale: 1, duration: 0.3 });
      }),
    ]);
    const rows = Array.from({ length: 400 }, (_, i) => `<li>word ${i}</li>`).join("");
    const dots = Array.from({ length: 100 }, () => `<i aria-hidden="true"></i>`).join("");
    document.body.append(hooked(`<ul>${rows}</ul>${dots}`));
    await flush();

    const touched = new Set(targetsOf(fromTo));
    const content = Array.from(touched).filter((node) => node.tagName === "LI");
    expect(content.length).toBe(40);
    expect(touched.size).toBeLessThanOrEqual(60);
    expect(touched.size).toBe(60);
  });

  it("(k) staggers at most 12 elements in one call", async () => {
    const fromTo = vi.spyOn(gsap, "fromTo");
    start([probe((node, api) => api.enter(node.querySelectorAll("li"), { y: 12, opacity: 0 }, { duration: 0.25, stagger: 0.03 }))]);
    document.body.append(hooked(`<ul>${"<li>w</li>".repeat(30)}</ul>`));
    await flush();
    expect(targetsOf(fromTo)).toHaveLength(12);
  });

  it("clamps content offsets, duration and a stagger that would outlast the scene", async () => {
    const fromTo = vi.spyOn(gsap, "fromTo");
    start([probe((node, api) => api.enter(node.querySelectorAll("li"), { x: 90, y: -90, opacity: 0 }, { duration: 2, stagger: 1 }))]);
    document.body.append(hooked(`<ul>${"<li>w</li>".repeat(5)}</ul>`));
    await flush();
    const [, from, to] = fromTo.mock.calls[0]!;
    expect(from).toMatchObject({ x: 24, y: -32 });
    expect((to as { duration: number }).duration).toBe(0.45);
    const stagger = (to as { stagger: number }).stagger;
    expect(0.45 + stagger * 4).toBeLessThanOrEqual(1.4 + 1e-9);
  });
});

describe("rule 10: cleanup", () => {
  it("(l) empties every overlay, removes its listeners and leaves no timer behind on stop", async () => {
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
    const removed = vi.spyOn(document, "removeEventListener");
    const stop = start([
      probe((node, api) => {
        for (const overlay of api.overlays(node)) overlay.append(document.createElement("b"));
        api.enter(node.querySelector("p"), { y: 8, opacity: 0 }, { duration: 0.3 });
      }),
    ]);
    const node = hooked(`<div data-motion-overlay="" aria-hidden="true"></div><p>x</p>`);
    document.body.append(node);
    await flush();
    const overlay = node.querySelector("[data-motion-overlay]")!;
    expect(overlay.children).toHaveLength(1);
    expect(vi.getTimerCount()).toBeGreaterThan(0);

    stop();

    expect(overlay.children).toHaveLength(0);
    expect(vi.getTimerCount()).toBe(0);
    expect(removed.mock.calls.map(([type]) => type).sort()).toEqual(["keydown", "pointerdown"]);
    expect(node.querySelector("p")!.style.opacity).toBe("");

    // Once stopped nothing reacts any more.
    const fromTo = vi.spyOn(gsap, "fromTo");
    document.body.append(hooked("<p>y</p>"));
    await flush();
    expect(fromTo).not.toHaveBeenCalled();
  });
});

describe("nested hooks", () => {
  const order: string[] = [];
  const inner = (): SceneRecipe => ({ id: "inner", hook: "inner", inserted: () => void order.push("inner") });

  beforeEach(() => {
    order.length = 0;
  });

  it("(m) skips a hooked node inside an entering hooked node by default", async () => {
    start([{ id: "outer", hook: "outer", inserted: () => void order.push("outer") }, inner()]);
    document.body.append(hooked(`<div data-motion="inner">i</div>`, "outer"));
    await flush();
    expect(order).toEqual(["outer"]);
  });

  it("(m) runs the inner handler after the outer one only when the outer recipe lists it in nested", async () => {
    start([{ id: "outer", hook: "outer", nested: ["inner"], inserted: () => void order.push("outer") }, inner()]);
    document.body.append(hooked(`<div data-motion="inner">i</div>`, "outer"));
    await flush();
    expect(order).toEqual(["outer", "inner"]);
  });

  it("(m) still runs a hooked node inserted into an existing hooked node", async () => {
    start([{ id: "outer", hook: "outer", inserted: () => void order.push("outer") }, inner()]);
    const outer = hooked("", "outer");
    document.body.append(outer);
    await flush();
    order.length = 0;
    outer.append(hooked("i", "inner"));
    await flush();
    expect(order).toEqual(["inner"]);
  });
});

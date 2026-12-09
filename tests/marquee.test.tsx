// @vitest-environment jsdom
import { act, cleanup, render } from "@testing-library/react";
import { gsap } from "gsap";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { MARQUEE_WORDS } from "@/features/illustration/illustration-words";
import { Marquee } from "@/features/landing/Marquee";
import { HERO_ENTRANCE_EVENT } from "@/features/landing/hero-words";
import { LOCALES, flatten, loadCatalog } from "./helpers";
import { installMotionStubs, setReducedMotion } from "./helpers-motion";

/**
 * M1 marquee strip (D-37, D-04, UI-SPEC G-06-3.4): the server strip, its place on the landing
 * page, and MarqueeMotion's loop with every pause rule (WCAG 2.2.2).
 */

const page = vi.hoisted(() => ({ locale: "en" }));

vi.mock("next-intl/server", async () => {
  const { flatten: flat, loadCatalog: load } = await import("./helpers");
  return {
    setRequestLocale: () => {},
    getTranslations: async (namespace: string) => {
      const messages = flat(load(page.locale));
      return (key: string) => messages[`${namespace}.${key}`] ?? `${namespace}.${key}`;
    },
  };
});
vi.mock("next/navigation", () => ({
  notFound: () => {
    throw new Error("notFound");
  },
}));
// The loader is a client island; its own tests cover it.
vi.mock("@/features/landing/LandingMotion", () => ({ LandingMotion: () => null }));

installMotionStubs();
const { default: MarqueeMotion } = await import("@/features/landing/MarqueeMotion");
const { default: LandingPage } = await import("@/app/[locale]/(public)/page");

const EXPECTED_WORDS = [
  ["xin chào", "vi"],
  ["hello", "en"],
  ["你好", "zh"],
  ["ghi nhớ", "vi"],
  ["remember", "en"],
  ["记住", "zh"],
  ["ngữ cảnh", "vi"],
  ["context", "en"],
  ["语境", "zh"],
  ["từ vựng", "vi"],
  ["vocabulary", "en"],
  ["词汇", "zh"],
];

function parse(html: string): HTMLElement {
  const host = document.createElement("div");
  host.innerHTML = html;
  return host;
}

/** IntersectionObserver fake that lets a test scroll the strip in and out of view. */
class CapturingObserver {
  static instances: CapturingObserver[] = [];
  targets: Element[] = [];
  disconnected = false;
  constructor(private readonly callback: (entries: { target: Element; isIntersecting: boolean }[]) => void) {
    CapturingObserver.instances.push(this);
  }
  observe(target: Element) {
    this.targets.push(target);
  }
  unobserve() {}
  disconnect() {
    this.disconnected = true;
  }
  takeRecords() {
    return [];
  }
  report(isIntersecting: boolean) {
    this.callback(this.targets.map((target) => ({ target, isIntersecting })));
  }
}

function setHidden(hidden: boolean) {
  Object.defineProperty(document, "visibilityState", {
    configurable: true,
    get: () => (hidden ? "hidden" : "visible"),
  });
  document.dispatchEvent(new Event("visibilitychange"));
}

beforeEach(() => {
  installMotionStubs();
  setReducedMotion(false);
  setHidden(false);
  CapturingObserver.instances = [];
  (globalThis as { IntersectionObserver?: unknown }).IntersectionObserver = CapturingObserver;
});

afterEach(() => {
  cleanup();
  document.body.innerHTML = "";
  vi.restoreAllMocks();
  vi.useRealTimers();
});

describe("MARQUEE_WORDS (D-04 typed decoration)", () => {
  it("holds the twelve G-06-3.4 words in order, each with its lang", () => {
    expect(MARQUEE_WORDS.map((word) => [word.text, word.lang])).toEqual(EXPECTED_WORDS);
  });
});

describe("Marquee (server markup)", () => {
  it("is one aria-hidden 40px indigo strip with a track of two identical groups", () => {
    const host = parse(renderToStaticMarkup(<Marquee />));
    const roots = host.querySelectorAll("[data-marquee]");
    expect(roots).toHaveLength(1);
    const root = roots[0]!;
    expect(host.firstElementChild).toBe(root);
    expect(root.getAttribute("aria-hidden")).toBe("true");
    const rootClasses = root.className.split(/\s+/);
    // D15-A11Y: overflow-hidden, not overflow-x-clip, so the words scrolled out of the strip are
    // clipped boxes for axe's contrast check (it read them as white on the page background).
    for (const cls of ["relative", "h-10", "overflow-hidden", "bg-primary", "text-primary-foreground"]) {
      expect(rootClasses).toContain(cls);
    }
    expect(rootClasses).not.toContain("overflow-x-clip");
    expect(rootClasses.some((cls) => /^rounded|^border/.test(cls))).toBe(false);

    const tracks = root.querySelectorAll("[data-marquee-track]");
    expect(tracks).toHaveLength(1);
    const track = tracks[0]!;
    expect(track.parentElement).toBe(root);
    for (const cls of ["flex", "w-max", "items-center"]) expect(track.className.split(/\s+/)).toContain(cls);

    const groups = Array.from(track.querySelectorAll(":scope > [data-marquee-group]"));
    expect(groups).toHaveLength(2);
    expect(groups[0]!.hasAttribute("data-marquee-clone")).toBe(false);
    expect(groups[1]!.hasAttribute("data-marquee-clone")).toBe(true);
    expect(groups[0]!.innerHTML).toBe(groups[1]!.innerHTML);
    for (const group of groups) {
      for (const cls of ["flex", "shrink-0", "items-center"]) expect(group.className.split(/\s+/)).toContain(cls);
    }
  });

  it("renders the twelve words twice per group with lang, each followed by a 16px sun sparkle", () => {
    const host = parse(renderToStaticMarkup(<Marquee />));
    for (const group of Array.from(host.querySelectorAll("[data-marquee-group]"))) {
      const words = Array.from(group.querySelectorAll(":scope > span"));
      expect(words).toHaveLength(24);
      expect(words.map((word) => [word.textContent, word.getAttribute("lang")])).toEqual([
        ...EXPECTED_WORDS,
        ...EXPECTED_WORDS,
      ]);
      for (const word of words) {
        const classes = word.className.split(/\s+/);
        for (const cls of ["whitespace-nowrap", "px-4", "font-heading", "text-base", "font-semibold", "leading-10"]) {
          expect(classes).toContain(cls);
        }
        const sparkle = word.nextElementSibling!;
        expect(sparkle.tagName.toLowerCase()).toBe("svg");
        expect(sparkle.getAttribute("width")).toBe("16");
        expect(sparkle.getAttribute("class")).toContain("fill-sun");
        expect(sparkle.getAttribute("aria-hidden")).toBe("true");
      }
      expect(group.querySelectorAll(":scope > svg")).toHaveLength(24);
    }
  });

  it("has no focusable or interactive child", () => {
    const host = parse(renderToStaticMarkup(<Marquee />));
    expect(host.querySelectorAll("a, button, input, select, textarea, [tabindex]")).toHaveLength(0);
    for (const svg of Array.from(host.querySelectorAll("svg"))) {
      expect(svg.getAttribute("focusable")).toBe("false");
    }
  });
});

describe("landing page (G-06-3 M1 placement)", () => {
  for (const locale of LOCALES) {
    it(`renders the strip before the hero h1 in ${locale}`, async () => {
      page.locale = locale;
      const element = await LandingPage({ params: Promise.resolve({ locale }) });
      const host = parse(renderToStaticMarkup(element));
      const strip = host.querySelector("[data-marquee]")!;
      const h1 = host.querySelector("h1")!;
      expect(strip).not.toBeNull();
      expect(host.querySelectorAll("[data-marquee]")).toHaveLength(1);
      expect(strip.compareDocumentPosition(h1) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
      expect(strip.contains(h1)).toBe(false);
      // Only the JSON-LD scripts may come first.
      let before = strip.previousElementSibling;
      while (before) {
        expect(before.tagName.toLowerCase()).toBe("script");
        before = before.previousElementSibling;
      }
      expect(h1.textContent).toBe(flatten(loadCatalog(locale))["landing.hero.title"]);
    });
  }
});

/**
 * The strip, a heading and the demo's Pause button. The button is enabled (as HeroDemoMotion leaves
 * it) unless `toggleDisabled`, its server state.
 */
function mountStrip({ toggleDisabled = false }: { toggleDisabled?: boolean } = {}) {
  const host = parse(
    renderToStaticMarkup(
      <>
        <Marquee />
        <h1>Title</h1>
        <div data-demo-root="">
          <button
            type="button"
            data-demo-toggle=""
            data-state="playing"
            aria-label="Pause animation"
            disabled={toggleDisabled}
          />
        </div>
      </>,
    ),
  );
  document.body.appendChild(host);
  const strip = host.querySelector<HTMLElement>("[data-marquee]")!;
  const track = host.querySelector<HTMLElement>("[data-marquee-track]")!;
  const toggle = host.querySelector<HTMLElement>("[data-demo-toggle]")!;
  return { host, strip, track, toggle };
}

function spyTo() {
  const to = gsap.to.bind(gsap);
  const calls: { targets: Element[]; vars: gsap.TweenVars; tween: gsap.core.Tween }[] = [];
  vi.spyOn(gsap, "to").mockImplementation(((targets: gsap.TweenTarget, vars: gsap.TweenVars) => {
    const tween = to(targets, vars);
    calls.push({
      targets: gsap.utils.toArray(targets).filter((t): t is Element => t instanceof Element),
      vars,
      tween,
    });
    return tween;
  }) as typeof gsap.to);
  return calls;
}

function enter() {
  act(() => {
    window.dispatchEvent(new Event(HERO_ENTRANCE_EVENT));
  });
}

describe("MarqueeMotion (M1)", () => {
  it("creates no tween under reduced motion; the strip stays the static server markup", () => {
    setReducedMotion(true);
    const { strip } = mountStrip();
    const before = strip.outerHTML;
    const calls = spyTo();
    const set = vi.spyOn(gsap, "set");
    render(<MarqueeMotion />);
    enter();
    expect(calls).toEqual([]);
    expect(set).not.toHaveBeenCalled();
    expect(strip.outerHTML).toBe(before);
  });

  it("waits for the entrance, then loops the track once: xPercent -50, ease none, 30 to 60s", () => {
    const { host, track } = mountStrip();
    const calls = spyTo();
    render(<MarqueeMotion />);
    expect(calls).toEqual([]);

    enter();

    expect(calls).toHaveLength(1);
    const [loop] = calls;
    expect(loop!.targets).toEqual([track]);
    expect(loop!.vars.xPercent).toBe(-50);
    expect(loop!.vars.ease).toBe("none");
    expect(loop!.vars.repeat).toBe(-1);
    expect(Number(loop!.vars.duration)).toBeGreaterThanOrEqual(30);
    expect(Number(loop!.vars.duration)).toBeLessThanOrEqual(60);
    expect(loop!.tween.paused()).toBe(false);
    // Never the demo or the heading.
    for (const call of calls) {
      for (const target of call.targets) {
        expect(host.querySelector("h1")!.contains(target)).toBe(false);
        expect(host.querySelector("[data-demo-root]")!.contains(target)).toBe(false);
      }
    }
  });

  it("starts on the 3000ms fallback when no entrance signal arrives", () => {
    vi.useFakeTimers();
    mountStrip();
    const calls = spyTo();
    render(<MarqueeMotion />);
    expect(calls).toHaveLength(0);
    act(() => {
      vi.advanceTimersByTime(3000);
    });
    expect(calls).toHaveLength(1);
  });

  it("pauses on hover, off screen and in a hidden tab, and resumes after each", () => {
    const { strip } = mountStrip();
    const calls = spyTo();
    render(<MarqueeMotion />);
    enter();
    const tween = calls[0]!.tween;
    const observer = CapturingObserver.instances.find((o) => o.targets.includes(strip))!;
    expect(observer).toBeDefined();

    act(() => {
      strip.dispatchEvent(new MouseEvent("pointerenter"));
    });
    expect(tween.paused()).toBe(true);
    act(() => {
      strip.dispatchEvent(new MouseEvent("pointerleave"));
    });
    expect(tween.paused()).toBe(false);

    act(() => observer.report(false));
    expect(tween.paused()).toBe(true);
    act(() => observer.report(true));
    expect(tween.paused()).toBe(false);

    act(() => setHidden(true));
    expect(tween.paused()).toBe(true);
    act(() => setHidden(false));
    expect(tween.paused()).toBe(false);
  });

  it("lets the Pause button win over hover, visibility and intersection until it plays again", async () => {
    const { strip, toggle } = mountStrip();
    const calls = spyTo();
    render(<MarqueeMotion />);
    enter();
    const tween = calls[0]!.tween;
    const observer = CapturingObserver.instances.find((o) => o.targets.includes(strip))!;

    toggle.dataset.state = "paused";
    await act(async () => {});
    expect(tween.paused()).toBe(true);

    act(() => {
      strip.dispatchEvent(new MouseEvent("pointerenter"));
      strip.dispatchEvent(new MouseEvent("pointerleave"));
    });
    expect(tween.paused()).toBe(true);
    act(() => setHidden(false));
    expect(tween.paused()).toBe(true);
    act(() => observer.report(true));
    expect(tween.paused()).toBe(true);

    toggle.dataset.state = "playing";
    await act(async () => {});
    expect(tween.paused()).toBe(false);
  });

  it("starts paused when the Pause button is already paused at the entrance", async () => {
    const { toggle } = mountStrip();
    toggle.dataset.state = "paused";
    const calls = spyTo();
    render(<MarqueeMotion />);
    enter();
    expect(calls[0]!.tween.paused()).toBe(true);
  });

  it("stays paused while the Pause button is missing or disabled, and plays once it is enabled (WCAG 2.2.2)", async () => {
    const { toggle } = mountStrip({ toggleDisabled: true });
    const calls = spyTo();
    render(<MarqueeMotion />);
    enter();
    const tween = calls[0]!.tween;
    expect(tween.paused()).toBe(true);

    // The demo chunk arrives and enables its button.
    toggle.removeAttribute("disabled");
    await act(async () => {});
    expect(tween.paused()).toBe(false);

    // A later failure state (disabled again) stops it again.
    toggle.setAttribute("disabled", "");
    await act(async () => {});
    expect(tween.paused()).toBe(true);
  });

  it("never plays when the page has no Pause button at all", () => {
    const { toggle } = mountStrip();
    toggle.remove();
    const calls = spyTo();
    render(<MarqueeMotion />);
    enter();
    expect(calls[0]!.tween.paused()).toBe(true);
  });

  it("disconnects its observers and removes its listeners on unmount", () => {
    const { strip } = mountStrip();
    const added: [EventTarget, string, unknown][] = [];
    const removed: [EventTarget, string, unknown][] = [];
    const types = new Set(["pointerenter", "pointerleave", "visibilitychange"]);
    const add = EventTarget.prototype.addEventListener;
    const remove = EventTarget.prototype.removeEventListener;
    vi.spyOn(EventTarget.prototype, "addEventListener").mockImplementation(function (
      this: EventTarget,
      type: string,
      listener: EventListenerOrEventListenerObject | null,
      options?: boolean | AddEventListenerOptions,
    ) {
      if (types.has(type) && (this === document || this === strip)) added.push([this, type, listener]);
      return add.call(this, type, listener, options);
    });
    vi.spyOn(EventTarget.prototype, "removeEventListener").mockImplementation(function (
      this: EventTarget,
      type: string,
      listener: EventListenerOrEventListenerObject | null,
      options?: boolean | EventListenerOptions,
    ) {
      if (types.has(type) && (this === document || this === strip)) removed.push([this, type, listener]);
      return remove.call(this, type, listener, options);
    });
    const disconnect = vi.spyOn(MutationObserver.prototype, "disconnect");

    const view = render(<MarqueeMotion />);
    enter();
    expect(added.length).toBeGreaterThanOrEqual(3);
    view.unmount();

    for (const [target, type, listener] of added) {
      expect(
        removed.some(([t, ty, l]) => t === target && ty === type && l === listener),
        `${type} removed`,
      ).toBe(true);
    }
    for (const observer of CapturingObserver.instances) expect(observer.disconnected).toBe(true);
    expect(disconnect).toHaveBeenCalled();
  });
});

// @vitest-environment jsdom
import { cleanup, render } from "@testing-library/react";
import { gsap } from "gsap";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { HeroDemo } from "@/features/landing/HeroDemo";
import { DEMO_HOLD_START } from "@/features/landing/demo-motion";
import type { Locale } from "@/i18n/routing";
import { flatten, loadCatalog } from "./helpers";
import { installMotionStubs, setReducedMotion } from "./helpers-motion";

// ScrollTrigger registration reads window.matchMedia at import time (Pitfall 9).
installMotionStubs();
const { default: HeroDemoMotion } = await import("@/features/landing/HeroDemoMotion");

const LOCALES: Locale[] = ["vi", "en", "zh"];

function labelsFor(locale: Locale) {
  const messages = flatten(loadCatalog(locale));
  return {
    alt: messages["landing.demo.alt"],
    passageLabel: messages["landing.demo.passageLabel"],
    saved: messages["landing.demo.saved"],
    pause: messages["landing.demo.pause"],
    play: messages["landing.demo.play"],
  };
}

function serverFrame(locale: Locale): HTMLElement {
  const host = document.createElement("div");
  host.innerHTML = renderToStaticMarkup(<HeroDemo locale={locale} labels={labelsFor(locale)} />);
  return host;
}

beforeEach(() => {
  installMotionStubs();
  setReducedMotion(false);
});

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

describe("hero demo server markup (D-22, WR-02)", () => {
  for (const locale of LOCALES) {
    it(`${locale}: reserves 300 / 416px with no dead gap and keeps the CSS fail-safe (G-06-3.5 #2, follow-up #1)`, () => {
      const host = serverFrame(locale);

      const frame = host.querySelector("[data-demo-root]")!;
      const frameClasses = frame.className.split(/\s+/);
      for (const cls of ["min-h-75", "lg:min-h-104", "relative", "z-10"]) {
        expect(frameClasses).toContain(cls);
      }
      // The old floors were taller than the content and left a dead gap under the flashcard.
      for (const cls of ["min-h-92", "sm:min-h-82", "lg:min-h-106", "lg:min-h-120"]) {
        expect(frameClasses).not.toContain(cls);
      }
      expect(frameClasses.filter((cls) => cls.startsWith("sm:min-h-"))).toEqual([]);
      expect(frame.className).toContain("ring-2");
      expect(frame.className).toContain("shadow-(--shadow-lift)");

      expect(host.querySelectorAll('[role="img"]')).toHaveLength(1);
      const mock = host.querySelector("[data-demo-mock]")!;
      expect(mock.className).toContain("motion-safe:animate-demo-failsafe");
      expect(mock.className).toContain("motion-safe:invisible");
    });

    it(`${locale}: keeps the selected ring and the underlines inside each padded word (D-28 #1)`, () => {
      const host = serverFrame(locale);

      const words = Array.from(host.querySelectorAll("[data-demo-word]"));
      expect(words.length).toBeGreaterThan(0);
      for (const word of words) {
        const classes = word.className.split(/\s+/);
        expect(classes).toContain("relative");
        expect(classes).toContain("inline-block");
        // No side padding: punctuation stays flush with the word ("coffee,").
        expect(classes.some((cls) => /^p[xlr]?-/.test(cls))).toBe(false);
        // Only the selected word takes side margin (follow-up #4); the others sit in the text as is.
        const margins = classes.filter((cls) => /^m[xlr]?-/.test(cls));
        if (word.querySelector("[data-demo-selected]")) {
          // 4px of room in a spaced passage, 8px in Chinese, so the ring never touches a neighbour.
          expect(margins).toEqual([locale === "en" ? "mx-2" : "mx-1"]);
        } else {
          expect(margins).toEqual([]);
        }
      }

      // Punctuation right after a highlighted word wraps with it, never alone on a new line.
      const glued = Array.from(host.querySelectorAll("[data-demo-mock] p > span.whitespace-nowrap"));
      expect(glued.map((span) => span.textContent)).toEqual(
        locale === "en" ? ["咖啡，", "散步。"] : ["coffee,", "park."],
      );
      for (const span of glued) expect(span.querySelectorAll("[data-demo-word]")).toHaveLength(1);
      expect(host.querySelector("[data-demo-mock] p")!.textContent).toBe(
        locale === "en"
          ? "我每天早上喝一杯咖啡，然后去公园散步。"
          : "Every morning I drink a cup of coffee, then take a walk in the park.",
      );

      // The block leaves 8px of side room so a line-start or line-end highlight is never clipped.
      const block = host.querySelector("[data-demo-scanline]")!.parentElement!;
      for (const cls of ["-mx-2", "px-2", "overflow-hidden"]) expect(block.className.split(/\s+/)).toContain(cls);

      const selected = host.querySelectorAll("[data-demo-selected]");
      expect(selected).toHaveLength(1);
      expect(selected[0]!.parentElement!.hasAttribute("data-demo-word")).toBe(true);
      const overlay = selected[0]!.className.split(/\s+/);
      // G-06-3.6: 4px past the word on the spacing grid, an inset ring of at least 3:1.
      for (const cls of [
        "absolute",
        "-inset-x-1",
        "inset-y-0.5",
        "rounded-md",
        "bg-primary/12",
        "ring-1",
        "ring-inset",
        "ring-primary/70",
      ]) {
        expect(overlay).toContain(cls);
      }
      expect(overlay).not.toContain("-inset-x-1.5");
      expect(overlay).not.toContain("ring-primary/50");

      const underlines = Array.from(host.querySelectorAll("[data-demo-underline]"));
      expect(underlines).toHaveLength(words.length);
      for (const underline of underlines) {
        expect(underline.className.split(/\s+/)).toContain("inset-x-0");
      }
    });
  }

  it("sizes the passage block to its text and the flashcard up from lg (G-06-3.5 #2, follow-up #1)", () => {
    const host = serverFrame("en");
    const passage = host.querySelector("[data-demo-mock] p")!;
    expect(passage.className).toContain("lg:text-2xl");
    expect(passage.className).toContain("lg:leading-11");
    const block = passage.parentElement!.className.split(/\s+/);
    // Below lg only the scan line's own height (36px) is reserved; the text sizes the rest.
    for (const cls of ["min-h-9", "lg:min-h-22"]) expect(block).toContain(cls);
    for (const cls of ["lg:min-h-36", "min-h-24", "sm:min-h-14"]) expect(block).not.toContain(cls);

    const card = host.querySelector("[data-demo-card]")!.className.split(/\s+/);
    for (const cls of ["rounded-xl", "min-h-44", "lg:min-h-52"]) expect(card).toContain(cls);
    expect(card).not.toContain("rounded-2xl");
  });
});

/**
 * Mounts the finished frame, forces the mock's computed visibility, then mounts the motion.
 * By default the headline entrance has already finished (an h1 marked done), so the demo
 * is free to play; `entered: false` leaves the demo waiting for the entrance.
 */
function mountDemo(visibility: "visible" | "hidden", { entered = true }: { entered?: boolean } = {}) {
  const timelineSpy = vi.spyOn(gsap, "timeline");
  if (entered) render(<h1 data-entrance="done">t</h1>);
  const view = render(<HeroDemo locale="en" labels={labelsFor("en")} />);
  const mock = view.container.querySelector<HTMLElement>("[data-demo-mock]")!;
  // jsdom loads no stylesheet: stand in for motion-safe:invisible or the fail-safe keyframe.
  mock.style.visibility = visibility;
  render(<HeroDemoMotion />);
  const tl = timelineSpy.mock.results[0]?.value as gsap.core.Timeline | undefined;
  return { ...view, mock, timelineSpy, tl };
}

describe("hero demo late chunk (WR-02, D-15)", () => {
  it("starts at 0 when the demo is still hidden", () => {
    const { tl, timelineSpy } = mountDemo("hidden");
    expect(timelineSpy).toHaveBeenCalledTimes(1);
    expect(tl!.time()).toBe(0);
  });

  it("holds the finished frame while the headline entrance has not finished (G-06-3 node budget)", () => {
    const { tl } = mountDemo("hidden", { entered: false });
    expect(tl!.paused()).toBe(true);
    expect(tl!.time()).toBeCloseTo(DEMO_HOLD_START, 5);
  });

  it("continues from the hold point when the fail-safe already showed the finished frame", () => {
    const { tl, timelineSpy } = mountDemo("visible");
    expect(timelineSpy).toHaveBeenCalledTimes(1);
    expect(tl!.time()).toBeGreaterThanOrEqual(DEMO_HOLD_START);
    expect(tl!.time()).toBeLessThan(DEMO_HOLD_START + 0.5);
  });

  it("creates nothing under reduced motion and leaves the mock without inline style", () => {
    setReducedMotion(true);
    const timelineSpy = vi.spyOn(gsap, "timeline");
    const view = render(<HeroDemo locale="en" labels={labelsFor("en")} />);
    render(<HeroDemoMotion />);
    const mock = view.container.querySelector<HTMLElement>("[data-demo-mock]")!;
    expect(timelineSpy).not.toHaveBeenCalled();
    expect(mock.getAttribute("style")).toBeNull();
  });
});

describe("hero demo Scene 2 beats (D-22)", () => {
  it("renders three hidden aria-hidden sparks in the server frame", () => {
    const host = serverFrame("en");
    const sparks = Array.from(host.querySelectorAll("[data-demo-spark]"));
    expect(sparks).toHaveLength(3);
    for (const spark of sparks) {
      expect(spark.getAttribute("aria-hidden")).toBe("true");
      expect(spark.getAttribute("focusable")).toBe("false");
      expect(spark.getAttribute("class")).toContain("opacity-0");
    }
    // Sparks sit next to the Saved badge, inside the aria-hidden mock subtree.
    expect(host.querySelector("[data-demo-mock] [data-demo-spark]")).not.toBeNull();
  });

  it("flies the sparks while the badge saves and settles every element at the hold point", () => {
    const { tl, container } = mountDemo("hidden");
    const sparks = Array.from(container.querySelectorAll<HTMLElement>("[data-demo-spark]"));
    const card = container.querySelector<HTMLElement>("[data-demo-card]")!;
    const saved = container.querySelector<HTMLElement>("[data-demo-saved]")!;
    const opacity = (el: Element) => Number(gsap.getProperty(el, "opacity"));

    tl!.pause();
    tl!.seek(5.7, false);
    expect(sparks.some((spark) => opacity(spark) > 0)).toBe(true);

    tl!.seek(DEMO_HOLD_START, false);
    for (const spark of sparks) expect(opacity(spark)).toBe(0);
    expect(Number(gsap.getProperty(card, "y"))).toBe(0);
    expect(Number(gsap.getProperty(card, "rotation"))).toBe(0);
    expect(Number(gsap.getProperty(card, "scaleX"))).toBe(1);
    expect(opacity(card)).toBe(1);
    expect(Number(gsap.getProperty(saved, "scaleX"))).toBe(1);
  });

  it("starts the flashcard swung out and the badge small at the reset beat", () => {
    const { tl, container } = mountDemo("hidden");
    const card = container.querySelector<HTMLElement>("[data-demo-card]")!;
    const saved = container.querySelector<HTMLElement>("[data-demo-saved]")!;
    tl!.pause();
    tl!.seek(0.1, false);
    expect(Number(gsap.getProperty(card, "y"))).toBe(32);
    expect(Number(gsap.getProperty(card, "rotation"))).toBe(-4);
    expect(Number(gsap.getProperty(card, "scaleX"))).toBe(0.92);
    expect(Number(gsap.getProperty(saved, "scaleX"))).toBe(0.5);
  });

  it("leaves the sparks untouched under reduced motion", () => {
    setReducedMotion(true);
    const view = render(<HeroDemo locale="en" labels={labelsFor("en")} />);
    render(<HeroDemoMotion />);
    for (const spark of Array.from(view.container.querySelectorAll("[data-demo-spark]"))) {
      expect(spark.getAttribute("style")).toBeNull();
    }
  });
});

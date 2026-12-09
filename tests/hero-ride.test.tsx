// @vitest-environment jsdom
import { act, cleanup, render } from "@testing-library/react";
import { gsap } from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { Hero } from "@/features/landing/Hero";
import { PIN_HERO_QUERY } from "@/features/landing/demo-motion";
import { flatten, loadCatalog } from "./helpers";
import { installMotionStubs, setReducedMotion, setViewport } from "./helpers-motion";

/**
 * M4 pinned hero ride (D-37, UI-SPEC G-06-3.4): HeroRideMotion over the real server hero. The
 * module registers ScrollTrigger, which reads window.matchMedia on load, so the stubs come first.
 */
installMotionStubs();
const { default: HeroRideMotion } = await import("@/features/landing/HeroRideMotion");

const messages = flatten(loadCatalog("en"));

function rect(top: number, height: number): DOMRect {
  return { top, bottom: top + height, left: 0, right: 100, width: 100, height, x: 0, y: top, toJSON: () => ({}) };
}

/** The hero starts below the 56px header and the 40px strip at the top of the page. */
const PIN_TOP = 96;

/**
 * Mounts the hero, stubs the layout that drives `rise` (jsdom has none), then the motion, in that
 * order, like the pinned How scene's tests. `free` is the space between the pinned wrapper's top
 * edge and the mascot's top edge at rest.
 */
function mountRide({ free = 0, pinTop = PIN_TOP }: { free?: number; pinTop?: number } = {}) {
  const view = render(
    <Hero
      locale="en"
      title={messages["landing.hero.title"]!}
      tagline={messages["landing.tagline"]!}
      ctaLabel={messages["landing.cta"]!}
      loginLabel={messages["landing.login"]!}
      aside={
        <div data-demo-root="" className="relative z-10">
          <button type="button" data-demo-toggle="" aria-label="Pause animation" />
          <p>demo passage</p>
        </div>
      }
    />,
  );
  const root = view.container;
  const pin = root.querySelector<HTMLElement>("[data-hero-pin]")!;
  const mascot = root.querySelector<HTMLElement>("[data-hero-mascot]")!;
  const paws = root.querySelector<HTMLElement>("[data-hero-mascot-paws]")!;
  pin.getBoundingClientRect = () => rect(pinTop, 700);
  mascot.getBoundingClientRect = () => rect(pinTop + free, 112);
  render(<HeroRideMotion />);
  return { root, pin, mascot, paws, view };
}

const triggers = () => ScrollTrigger.getAll();
const timeline = () => triggers()[0]!.animation as gsap.core.Timeline;
const tweensOf = (tl: gsap.core.Timeline) => tl.getChildren(true, true, false) as gsap.core.Tween[];
const targetsOf = (tl: gsap.core.Timeline) => tweensOf(tl).flatMap((tween) => tween.targets() as Element[]);
const animatesY = (tween: gsap.core.Tween) =>
  tween.vars.y !== undefined || (tween.vars.startAt as gsap.TweenVars | undefined)?.y !== undefined;
const yTweensOn = (tl: gsap.core.Timeline, element: Element) =>
  tweensOf(tl).filter((tween) => (tween.targets() as Element[]).includes(element) && animatesY(tween));
const y = (element: Element) => Number(gsap.getProperty(element, "y"));
/** gsap.matchMedia ignores two changes less than 2ms apart. */
const settle = () => new Promise((resolve) => setTimeout(resolve, 10));

beforeEach(() => {
  installMotionStubs();
  setReducedMotion(false);
});

afterEach(() => {
  cleanup();
  ScrollTrigger.getAll().forEach((trigger) => trigger.kill());
});

describe("pinned hero ride condition and trigger", () => {
  it("matches laptop-sized windows only", () => {
    expect(window.matchMedia(PIN_HERO_QUERY).matches).toBe(true);
    for (const size of [
      { width: 900, height: 800 },
      { width: 1280, height: 1000 },
      { width: 1280, height: 600 },
    ]) {
      act(() => setViewport(size));
      expect(window.matchMedia(PIN_HERO_QUERY).matches, JSON.stringify(size)).toBe(false);
    }
    act(() => setViewport({ width: 1280, height: 800 }));
    setReducedMotion(true);
    expect(window.matchMedia(PIN_HERO_QUERY).matches).toBe(false);
  });

  it("pins the hero wrapper for 600px with a scrubbed timeline at 1280 x 800", () => {
    setViewport({ width: 1280, height: 800 });
    const { pin } = mountRide();

    expect(triggers()).toHaveLength(1);
    expect(triggers()[0]!.vars).toMatchObject({
      pin: true,
      start: "top top",
      end: "+=600",
      scrub: 0.6,
      anticipatePin: 1,
      invalidateOnRefresh: true,
    });
    expect(triggers()[0]!.trigger).toBe(pin);
    expect(timeline().getChildren(false, false, true)).toHaveLength(0);
    expect(timeline().duration()).toBe(3);
  });

  it("never jumps a reader who is already at or past the hero's top edge", () => {
    setViewport({ width: 1280, height: 800 });
    const { pin } = mountRide({ free: 60, pinTop: 0 });

    expect(triggers()).toHaveLength(0);
    expect(pin.style.cssText).toBe("");
  });

  for (const [label, size, reduced] of [
    ["900 x 800", { width: 900, height: 800 }, false],
    ["1280 x 1000", { width: 1280, height: 1000 }, false],
    ["1280 x 600", { width: 1280, height: 600 }, false],
    ["1280 x 800 under reduced motion", { width: 1280, height: 800 }, true],
  ] as const) {
    it(`creates no trigger and no tween at ${label}`, () => {
      setReducedMotion(reduced);
      setViewport(size);
      const { root, mascot, paws } = mountRide({ free: 60 });

      expect(triggers()).toHaveLength(0);
      expect(gsap.getTweensOf(mascot)).toHaveLength(0);
      expect(gsap.getTweensOf(paws)).toHaveLength(0);
      for (const element of root.querySelectorAll<HTMLElement>("[data-parallax], [data-hero-mascot], [data-hero-mascot-paws]")) {
        expect(element.style.cssText).toBe("");
      }
    });
  }

  it("reverts the pin and every inline style when the window grows too tall or motion is reduced", async () => {
    setViewport({ width: 1280, height: 800 });
    const { root } = mountRide({ free: 60 });
    expect(triggers()).toHaveLength(1);

    await settle();
    act(() => setViewport({ width: 1280, height: 1000 }));
    expect(triggers()).toHaveLength(0);
    expect(root.querySelector(".pin-spacer")).toBeNull();
    expect(root.querySelector<HTMLElement>("[data-hero-pin]")!.style.cssText).toBe("");
    for (const element of root.querySelectorAll<HTMLElement>("[data-parallax], [data-hero-mascot], [data-hero-mascot-paws]")) {
      expect(["", "none", "translate(0px)"]).toContain(element.style.transform);
      expect(["", "1"]).toContain(element.style.opacity);
    }

    await settle();
    act(() => setViewport({ width: 1280, height: 800 }));
    expect(triggers()).toHaveLength(1);
    await settle();
    act(() => setReducedMotion(true));
    expect(triggers()).toHaveLength(0);
  });
});

describe("what the ride moves", () => {
  it("never targets the headline, its letters or words, the tagline, a link, a button or the demo", () => {
    setViewport({ width: 1280, height: 800 });
    const { root } = mountRide({ free: 60 });
    const targets = targetsOf(timeline());

    expect(targets.length).toBeGreaterThan(0);
    for (const target of targets) {
      expect(target instanceof Element).toBe(true);
      expect(target.closest("h1, p, a, button, [data-demo-root]"), target.outerHTML.slice(0, 80)).toBeNull();
      expect(target.matches("[data-hero-char], [data-hero-word]")).toBe(false);
      expect(target.closest("[data-hero-pin]")).not.toBeNull();
    }
    expect(root.querySelector("h1")!.getAttribute("style")).toBeNull();
  });

  it("never tweens the mascot's pupils or eyes (they belong to the mascot's own life)", () => {
    setViewport({ width: 1280, height: 800 });
    mountRide({ free: 60 });

    for (const target of targetsOf(timeline())) {
      expect(target.getAttribute("data-mascot-part") ?? "").not.toMatch(/^(pupil|eye)/);
    }
  });

  it("moves only the wrappers: mascot, its paws, five bubbles and two blobs, and the mascot's mouth and cheeks", () => {
    setViewport({ width: 1280, height: 800 });
    const { root, mascot, paws } = mountRide({ free: 60 });
    const targets = new Set(targetsOf(timeline()));
    const wrappers = Array.from(root.querySelectorAll("[data-parallax]"));

    expect(wrappers).toHaveLength(7);
    for (const wrapper of wrappers) expect(targets.has(wrapper)).toBe(true);
    expect(targets.has(mascot)).toBe(true);
    expect(targets.has(paws)).toBe(true);
    const parts = Array.from(targets).filter((target) => target.hasAttribute("data-mascot-part"));
    expect(parts.map((part) => part.getAttribute("data-mascot-part")).sort()).toEqual([
      "cheek-l",
      "cheek-r",
      "mouth-open",
      "mouth-smile",
    ]);
  });

  it("drifts the bubbles 14px with multipliers 0.6 to 1.4 and the blobs 40px by the end of the first beat", () => {
    setViewport({ width: 1280, height: 800 });
    const { root } = mountRide({ free: 60 });
    const tl = timeline();
    tl.time(1);

    const bubbles = Array.from(root.querySelectorAll<HTMLElement>("[data-parallax]")).filter((wrapper) =>
      wrapper.querySelector("[data-hero-bubble]"),
    );
    const blobs = Array.from(root.querySelectorAll<HTMLElement>("[data-parallax]")).filter(
      (wrapper) => !wrapper.querySelector("[data-hero-bubble]"),
    );
    expect(bubbles).toHaveLength(5);
    expect(blobs).toHaveLength(2);
    bubbles.forEach((bubble, index) => expect(y(bubble)).toBeCloseTo(-14 * (0.6 + index * 0.2), 5));
    for (const blob of blobs) expect(y(blob)).toBeCloseTo(-40, 5);
    // Further scrolling moves neither (the later beats belong to the mascot).
    tl.progress(1);
    for (const blob of blobs) expect(y(blob)).toBeCloseTo(-40, 5);
  });

  it("swaps the mouth and leans in the look beat, then cheers with cheeks at 1.25 and rotation back to 0", () => {
    setViewport({ width: 1280, height: 800 });
    const { mascot } = mountRide({ free: 60 });
    const tl = timeline();
    const part = (name: string) => mascot.querySelector(`[data-mascot-part="${name}"]`)!;

    // Straight after mounting, before any scroll: the first beat's tilt, not a later beat's start.
    expect(Number(gsap.getProperty(mascot, "rotation"))).toBeCloseTo(4, 5);
    tl.time(0);
    expect(Number(gsap.getProperty(part("mouth-open"), "opacity"))).toBe(0);
    expect(Number(gsap.getProperty(mascot, "rotation"))).toBeCloseTo(4, 5);
    tl.time(2);
    expect(Number(gsap.getProperty(part("mouth-open"), "opacity"))).toBe(1);
    expect(Number(gsap.getProperty(part("mouth-smile"), "opacity"))).toBe(0);
    expect(Number(gsap.getProperty(mascot, "rotation"))).toBeCloseTo(-5, 5);
    tl.time(3);
    expect(Number(gsap.getProperty(mascot, "rotation"))).toBeCloseTo(0, 5);
    expect(Number(gsap.getProperty(part("cheek-l"), "scale"))).toBeCloseTo(1.25, 5);
    expect(Number(gsap.getProperty(part("cheek-r"), "scale"))).toBeCloseTo(1.25, 5);
  });
});

describe("rise cap", () => {
  it("rises by the free space above the mascot minus 8px (30px free: 22) and the cheer adds nothing beyond that room", () => {
    setViewport({ width: 1280, height: 800 });
    const { mascot } = mountRide({ free: 30 });
    const tl = timeline();

    tl.time(0);
    expect(y(mascot)).toBe(0);
    tl.time(1);
    expect(y(mascot)).toBeCloseTo(-22, 5);
    tl.time(2);
    expect(y(mascot)).toBeCloseTo(-22, 5);
    tl.progress(1);
    expect(y(mascot)).toBeCloseTo(-22, 5);
  });

  it("caps the rise at 48px (200px free) and the cheer climb at 16px: 64 at most", () => {
    setViewport({ width: 1280, height: 800 });
    const { mascot } = mountRide({ free: 200 });
    const tl = timeline();

    tl.time(1);
    expect(y(mascot)).toBeCloseTo(-48, 5);
    tl.time(2);
    expect(y(mascot)).toBeCloseTo(-48, 5);
    tl.progress(1);
    expect(y(mascot)).toBeCloseTo(-64, 5);
  });

  it("never lifts the mascot's top edge closer than 8px to the pinned wrapper's top edge, cheer included", () => {
    setViewport({ width: 1280, height: 800 });
    for (const free of [20, 30, 45, 56, 60, 64, 72, 200]) {
      mountRide({ free });
      const tl = timeline();
      for (const time of [0, 0.5, 1, 1.5, 2, 2.5, 3]) {
        tl.time(time);
        const top = free + y(document.querySelector("[data-hero-mascot]")!);
        expect(top, `free ${free} at ${time}`).toBeGreaterThanOrEqual(8 - 1e-9);
      }
      cleanup();
      ScrollTrigger.getAll().forEach((trigger) => trigger.kill());
    }
  });

  it("skips the mascot's climb when under 12px of rise is left (15px free: rise 7) but keeps the pin", () => {
    setViewport({ width: 1280, height: 800 });
    const { mascot, paws } = mountRide({ free: 15 });
    const tl = timeline();

    expect(triggers()).toHaveLength(1);
    expect(yTweensOn(tl, mascot)).toHaveLength(0);
    expect(yTweensOn(tl, paws)).toHaveLength(0);
    tl.progress(1);
    expect(y(mascot)).toBe(0);
    expect(y(paws)).toBe(0);
  });
});

describe("mascot paws (G-06-3.8: they move with the mascot)", () => {
  it("rides the paws up with the mascot and fades them, so they never stay on the card edge", () => {
    setViewport({ width: 1280, height: 800 });
    const { mascot, paws } = mountRide({ free: 30 });
    const tl = timeline();

    tl.time(0);
    expect(y(paws)).toBe(0);
    expect(Number(gsap.getProperty(paws, "opacity"))).toBe(1);
    tl.time(1);
    expect(y(paws)).toBeCloseTo(y(mascot), 5);
    expect(y(paws)).toBeCloseTo(-22, 5);
    expect(Number(gsap.getProperty(paws, "opacity"))).toBe(0);
    tl.time(0);
    expect(y(paws)).toBe(0);
    expect(Number(gsap.getProperty(paws, "opacity"))).toBe(1);
  });
});

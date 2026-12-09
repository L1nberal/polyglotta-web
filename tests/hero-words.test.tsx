// @vitest-environment jsdom
import { cleanup, render } from "@testing-library/react";
import { gsap } from "gsap";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { Hero } from "@/features/landing/Hero";
import {
  DEMO_BEAT_EVENT,
  HERO_ENTRANCE_EVENT,
  HERO_ENTRANCE_FALLBACK_MS,
  HERO_HOP_LATE_MS,
  splitHeroTitle,
  splitHeroUnits,
  whenHeroEntranceDone,
} from "@/features/landing/hero-words";
import { LOCALES, flatten, loadCatalog } from "./helpers";
import { installMotionStubs, setReducedMotion } from "./helpers-motion";

// Import the motion module only after the matchMedia stub exists (Pitfall 9).
installMotionStubs();
const { default: HeroWordsMotion } = await import("@/features/landing/HeroWordsMotion");

// Only these properties may be animated; every other vars key is tween configuration or
// bookkeeping GSAP adds itself (parent, overwrite, ...).
const ANIMATED_KEYS = new Set(["y", "rotation", "scale"]);
const CONFIG_KEYS = new Set([
  "duration",
  "ease",
  "stagger",
  "clearProps",
  "parent",
  "overwrite",
  "delay",
  "immediateRender",
]);

/** Counts HERO_ENTRANCE_EVENT on window until the returned stop() is called. */
function countEntranceEvents() {
  let count = 0;
  const listener = () => {
    count += 1;
  };
  window.addEventListener(HERO_ENTRANCE_EVENT, listener);
  return {
    get count() {
      return count;
    },
    stop: () => window.removeEventListener(HERO_ENTRANCE_EVENT, listener),
  };
}

function titleOf(locale: (typeof LOCALES)[number]): string {
  return flatten(loadCatalog(locale))["landing.hero.title"]!;
}

function heroMarkup(locale: (typeof LOCALES)[number]): string {
  const messages = flatten(loadCatalog(locale));
  return renderToStaticMarkup(
    <Hero
      locale={locale}
      title={messages["landing.hero.title"]!}
      tagline={messages["landing.tagline"]!}
      ctaLabel={messages["landing.cta"]!}
      loginLabel={messages["landing.login"]!}
    />,
  );
}

function mountHero(locale: (typeof LOCALES)[number]): HTMLElement {
  const host = document.createElement("div");
  host.innerHTML = heroMarkup(locale);
  document.body.appendChild(host);
  return host;
}

beforeEach(() => {
  installMotionStubs();
  setReducedMotion(false);
});

afterEach(() => {
  cleanup();
  document.body.innerHTML = "";
  vi.restoreAllMocks();
  vi.useRealTimers();
});

describe("splitHeroUnits", () => {
  it("splits an English word into one unit per code point", () => {
    expect(splitHeroUnits("Turn", "en")).toEqual(["T", "u", "r", "n"]);
  });

  it("splits every Chinese word of the title into single code points", () => {
    for (const segment of splitHeroTitle(titleOf("zh"), "zh").filter((part) => part.word)) {
      const units = splitHeroUnits(segment.text, "zh");
      expect(units.join("")).toBe(segment.text);
      for (const unit of units) expect(Array.from(unit)).toHaveLength(1);
    }
  });

  it("keeps a Vietnamese word whole so its stacked diacritics are never split", () => {
    expect(splitHeroUnits("những", "vi")).toEqual(["những"]);
    expect(splitHeroUnits("Biến", "vi")).toEqual(["Biến"]);
  });

  it("falls back to the whole word when a grapheme cluster spans more than one code point", () => {
    // "e" followed by a combining acute accent is one grapheme of two code points.
    const word = "café";
    expect(splitHeroUnits(word, "en")).toEqual([word]);
    expect(splitHeroUnits("\u{1F44D}\u{1F3FD}ok", "en")).toEqual(["\u{1F44D}\u{1F3FD}ok"]);
  });

  it("names the page-local events and the fallback", () => {
    expect(HERO_ENTRANCE_EVENT).toBe("polyglot:hero-entrance-done");
    expect(DEMO_BEAT_EVENT).toBe("polyglot:demo-beat");
    expect(HERO_ENTRANCE_FALLBACK_MS).toBe(3000);
  });
});

describe("whenHeroEntranceDone", () => {
  it("starts at once when the h1 already carries data-entrance=done", () => {
    document.body.innerHTML = '<h1 data-entrance="done">t</h1>';
    const start = vi.fn();
    const stop = whenHeroEntranceDone(start);
    expect(start).toHaveBeenCalledTimes(1);
    window.dispatchEvent(new Event(HERO_ENTRANCE_EVENT));
    stop();
    expect(start).toHaveBeenCalledTimes(1);
  });

  it("starts once on the window event and ignores the later fallback", () => {
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
    document.body.innerHTML = "<h1>t</h1>";
    const start = vi.fn();
    const stop = whenHeroEntranceDone(start);
    expect(start).not.toHaveBeenCalled();
    window.dispatchEvent(new Event(HERO_ENTRANCE_EVENT));
    expect(start).toHaveBeenCalledTimes(1);
    vi.advanceTimersByTime(HERO_ENTRANCE_FALLBACK_MS);
    window.dispatchEvent(new Event(HERO_ENTRANCE_EVENT));
    expect(start).toHaveBeenCalledTimes(1);
    stop();
  });

  it("starts on the fallback timeout when no signal arrives", () => {
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
    document.body.innerHTML = "<h1>t</h1>";
    const start = vi.fn();
    const stop = whenHeroEntranceDone(start);
    vi.advanceTimersByTime(HERO_ENTRANCE_FALLBACK_MS - 1);
    expect(start).not.toHaveBeenCalled();
    vi.advanceTimersByTime(1);
    expect(start).toHaveBeenCalledTimes(1);
    stop();
  });

  it("never starts after its cleanup ran", () => {
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
    document.body.innerHTML = "<h1>t</h1>";
    const start = vi.fn();
    const stop = whenHeroEntranceDone(start);
    stop();
    window.dispatchEvent(new Event(HERO_ENTRANCE_EVENT));
    vi.advanceTimersByTime(HERO_ENTRANCE_FALLBACK_MS * 2);
    expect(start).not.toHaveBeenCalled();
  });
});

describe("splitHeroTitle", () => {
  for (const locale of LOCALES) {
    it(`round-trips landing.hero.title in ${locale}`, () => {
      const title = titleOf(locale);
      const segments = splitHeroTitle(title, locale);
      expect(segments.map((segment) => segment.text).join("")).toBe(title);
      expect(segments.filter((segment) => segment.word).length).toBeGreaterThan(0);
    });
  }

  it("splits en and vi on whitespace and keeps the whitespace as non-word text", () => {
    const segments = splitHeroTitle("Biến  những gì", "vi");
    expect(segments).toEqual([
      { text: "Biến", word: true },
      { text: "  ", word: false },
      { text: "những", word: true },
      { text: " ", word: false },
      { text: "gì", word: true },
    ]);
  });

  it("segments Chinese into several words and joins punctuation to the previous word", () => {
    const segments = splitHeroTitle(titleOf("zh"), "zh");
    const words = segments.filter((segment) => segment.word);
    expect(words.length).toBeGreaterThan(1);
    for (const segment of segments) {
      expect(segment.text, "no segment is punctuation alone").not.toMatch(/^[\p{P}\s]+$/u);
    }
    expect(words[words.length - 1]!.text.endsWith("。")).toBe(true);
  });
});

describe("hero markup (server render)", () => {
  for (const locale of LOCALES) {
    it(`renders the title as word spans with one accent word in ${locale}`, () => {
      const host = mountHero(locale);
      const h1 = host.querySelector("h1")!;
      const title = titleOf(locale);
      expect(h1.textContent).toBe(title);

      const wordCount = splitHeroTitle(title, locale).filter((segment) => segment.word).length;
      const words = h1.querySelectorAll("[data-hero-word]");
      expect(words).toHaveLength(wordCount);

      const accents = h1.querySelectorAll("[data-hero-accent]");
      expect(accents).toHaveLength(1);
      expect(accents[0]).toBe(words[words.length - 1]);
    });
  }

  it("never puts a char span across a word boundary (whitespace stays plain text in the h1)", () => {
    const host = mountHero("en");
    for (const char of host.querySelectorAll("[data-hero-char]")) {
      expect(char.parentElement!.hasAttribute("data-hero-word")).toBe(true);
      expect(char.textContent).not.toMatch(/\s/);
    }
  });
});

describe("HeroWordsMotion", () => {
  function spyTimelines() {
    const timelines: gsap.core.Timeline[] = [];
    const original = gsap.timeline.bind(gsap);
    const timelineSpy = vi.spyOn(gsap, "timeline").mockImplementation((vars) => {
      const tl = original(vars);
      timelines.push(tl);
      return tl;
    });
    const toSpy = vi.spyOn(gsap, "to");
    return { timelines, timelineSpy, toSpy };
  }

  it("creates no tween under reduced motion", () => {
    setReducedMotion(true);
    mountHero("en");
    const { timelineSpy, toSpy } = spyTimelines();
    render(<HeroWordsMotion />);
    expect(timelineSpy).not.toHaveBeenCalled();
    expect(toSpy).not.toHaveBeenCalled();
  });

  // The hero also runs a bubble timeline (hero-illustration.test.tsx); pick the headline bounce.
  function hopTimelines(timelines: gsap.core.Timeline[]): gsap.core.Timeline[] {
    return timelines.filter((tl) =>
      (tl.getChildren(false, true, false) as gsap.core.Tween[]).some((tween) =>
        (tween.targets() as Element[]).some(
          (target) => target.hasAttribute("data-hero-char") || target.hasAttribute("data-hero-word"),
        ),
      ),
    );
  }

  /** The M2 rotation of unit i (UI-SPEC G-06-3.4). */
  const liftRotation = (i: number) => (i % 2 ? 1 : -1) * (4 + (i % 3) * 2);

  function expectTransformOnly(tweens: gsap.core.Tween[], units: Element[]) {
    expect(tweens.length).toBeGreaterThan(0);
    for (const tween of tweens) {
      expect(tween.targets()).toEqual(units);
      const keys = Object.keys(tween.vars);
      for (const key of keys.filter((k) => !CONFIG_KEYS.has(k))) {
        expect(ANIMATED_KEYS.has(key), `unexpected animated key ${key}`).toBe(true);
      }
      expect(keys).not.toContain("opacity");
      expect(keys).not.toContain("autoAlpha");
      expect(keys).not.toContain("visibility");
    }
  }

  it("bounces every English letter with transform-only tweens (M2: lift, then elastic settle)", () => {
    vi.spyOn(performance, "now").mockReturnValue(100);
    const host = mountHero("en");
    const { timelines: allTimelines, toSpy } = spyTimelines();
    render(<HeroWordsMotion />);

    const timelines = hopTimelines(allTimelines);
    expect(timelines).toHaveLength(1);
    expect(toSpy).not.toHaveBeenCalled();

    const chars = Array.from(host.querySelectorAll("[data-hero-char]"));
    expect(chars.length).toBeGreaterThan(10);
    const tweens = timelines[0]!.getChildren(false, true, false) as gsap.core.Tween[];
    expectTransformOnly(tweens, chars);
    expect(tweens).toHaveLength(2);

    const [lift, settle] = tweens as [gsap.core.Tween, gsap.core.Tween];
    const step = Math.min(0.03, 0.9 / chars.length);
    expect(lift.vars).toMatchObject({ y: -22, scale: 1.12, duration: 0.28, ease: "power2.out", stagger: step });
    const rotation = lift.vars.rotation as (i: number) => number;
    for (const i of [0, 1, 2, 3, 4, 5]) expect(rotation(i)).toBe(liftRotation(i));
    expect(settle.vars).toMatchObject({
      y: 0,
      rotation: 0,
      scale: 1,
      duration: 1.15,
      ease: "elastic.out(1, 0.4)",
      stagger: step,
      clearProps: "transform",
    });
    expect(settle.startTime()).toBeCloseTo(0.28, 5);
  });

  it("bounces Vietnamese whole words (never letters) with back.out(2.2) and stagger 0.09", () => {
    vi.spyOn(performance, "now").mockReturnValue(100);
    const host = mountHero("vi");
    const { timelines: allTimelines } = spyTimelines();
    render(<HeroWordsMotion />);

    expect(host.querySelectorAll("[data-hero-char]")).toHaveLength(0);
    const timelines = hopTimelines(allTimelines);
    expect(timelines).toHaveLength(1);
    const words = Array.from(host.querySelectorAll("[data-hero-word]"));
    const tweens = timelines[0]!.getChildren(false, true, false) as gsap.core.Tween[];
    expectTransformOnly(tweens, words);

    const [lift, settle] = tweens as [gsap.core.Tween, gsap.core.Tween];
    // Whole words keep the rise but grow 3% and tilt 2 to 4 degrees, so two neighbouring
    // words never close the space between them mid-bounce (G-06-3 follow-up #5).
    expect(lift.vars).toMatchObject({ y: -22, scale: 1.03, duration: 0.28, stagger: 0.09 });
    const rotation = lift.vars.rotation as (i: number) => number;
    expect([0, 1, 2, 3, 4, 5].map(rotation)).toEqual([-2, 3, -4, 2, -3, 4]);
    expect(settle.vars).toMatchObject({ y: 0, rotation: 0, scale: 1, ease: "back.out(2.2)", stagger: 0.09, clearProps: "transform" });
  });

  it("bounces Chinese characters with the same rise but no growth and a small tilt (follow-up #5)", () => {
    vi.spyOn(performance, "now").mockReturnValue(100);
    const host = mountHero("zh");
    const { timelines: allTimelines } = spyTimelines();
    render(<HeroWordsMotion />);

    const chars = Array.from(host.querySelectorAll("[data-hero-char]"));
    expect(chars.length).toBeGreaterThan(10);
    const timelines = hopTimelines(allTimelines);
    expect(timelines).toHaveLength(1);
    const tweens = timelines[0]!.getChildren(false, true, false) as gsap.core.Tween[];
    expectTransformOnly(tweens, chars);

    const [lift, settle] = tweens as [gsap.core.Tween, gsap.core.Tween];
    const step = Math.min(0.03, 0.9 / chars.length);
    expect(lift.vars).toMatchObject({ y: -22, scale: 1, duration: 0.28, ease: "power2.out", stagger: step });
    const rotation = lift.vars.rotation as (i: number) => number;
    expect([0, 1, 2, 3, 4, 5].map(rotation)).toEqual([-2, 2.5, -3, 2, -2.5, 3]);
    expect(settle.vars).toMatchObject({ y: 0, rotation: 0, scale: 1, ease: "elastic.out(1, 0.4)", stagger: step });
  });

  it("marks the h1 done and dispatches one entrance event when the bounce completes", () => {
    vi.spyOn(performance, "now").mockReturnValue(100);
    const host = mountHero("en");
    const { timelines: allTimelines } = spyTimelines();
    const events = countEntranceEvents();
    render(<HeroWordsMotion />);

    const h1 = host.querySelector("h1")!;
    expect(h1.dataset.entrance).toBeUndefined();
    expect(events.count).toBe(0);

    hopTimelines(allTimelines)[0]!.progress(1);
    expect(h1.dataset.entrance).toBe("done");
    expect(events.count).toBe(1);
    events.stop();
  });

  it("skips the bounce when the module starts later than the late threshold and signals at once", () => {
    const host = mountHero("en");
    const { timelines, toSpy } = spyTimelines();
    const events = countEntranceEvents();
    vi.spyOn(performance, "now").mockReturnValue(HERO_HOP_LATE_MS + 1000);
    render(<HeroWordsMotion />);
    expect(hopTimelines(timelines)).toHaveLength(0);
    expect(toSpy).not.toHaveBeenCalled();
    expect(host.querySelector("h1")!.dataset.entrance).toBe("done");
    expect(events.count).toBe(1);
    events.stop();
  });

  it("creates nothing and marks nothing under reduced motion", () => {
    setReducedMotion(true);
    const host = mountHero("en");
    const events = countEntranceEvents();
    render(<HeroWordsMotion />);
    expect(host.querySelector("h1")!.hasAttribute("data-entrance")).toBe(false);
    expect(events.count).toBe(0);
    events.stop();
  });

  it("never gives the tagline, the calls to action or the h1 an inline style", () => {
    const host = mountHero("en");
    render(<HeroWordsMotion />);
    expect(host.querySelector("h1")!.hasAttribute("style")).toBe(false);
    expect(host.querySelector("p")!.hasAttribute("style")).toBe(false);
    const links = host.querySelectorAll("a");
    expect(links).toHaveLength(2);
    for (const link of links) expect(link.hasAttribute("style")).toBe(false);
  });

  it("renders nothing itself", () => {
    mountHero("en");
    const { container } = render(<HeroWordsMotion />);
    expect(container.innerHTML).toBe("");
  });
});

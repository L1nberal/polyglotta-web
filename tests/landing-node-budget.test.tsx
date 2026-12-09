// @vitest-environment jsdom
import { act, cleanup, render } from "@testing-library/react";
import { gsap } from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { Hero } from "@/features/landing/Hero";
import { HeroDemo } from "@/features/landing/HeroDemo";
import { Marquee } from "@/features/landing/Marquee";
import { flatten, loadCatalog } from "./helpers";
import { installMotionStubs, setReducedMotion } from "./helpers-motion";

/**
 * Concurrent animated node cap of the hero (G-06-3 node budget, UI-SPEC "Budgets and checks",
 * T-06-83). The byte-measuring check-motion-budget.mjs cannot count nodes, so this test does.
 *
 * Sequencing makes the cap true: the headline entrance (letters, at most 48) and the five bubbles
 * are the only motion until the entrance completes or is skipped; the marquee, the mascot loops and
 * the hero demo loop wait for it. So at most 53 nodes move before the entrance and at most 60 after.
 * Every locale is mounted (vi splits the title by word, en and zh by code point), because the
 * approved G-06-4 titles differ in unit count and the cap must hold for each of them.
 *
 * "Moving" means: an element targeted by a tween that is not finished and has no paused ancestor
 * (itself included). The demo timeline built at mount and held paused at DEMO_HOLD_START, quickTo's
 * paused tweens and finished timelines do not count; a repeating timeline counts all its children.
 */

installMotionStubs();
const { default: HeroWordsMotion } = await import("@/features/landing/HeroWordsMotion");
const { default: HeroDemoMotion } = await import("@/features/landing/HeroDemoMotion");
const { default: MarqueeMotion } = await import("@/features/landing/MarqueeMotion");
const { default: MascotMotion } = await import("@/features/landing/MascotMotion");

const PHASE_1_MAX = 53;
const PHASE_2_MAX = 60;

const LOCALES = ["vi", "en", "zh"] as const;
type Locale = (typeof LOCALES)[number];

/** The strip, the real hero (the title of `locale`) and the real demo, as served. */
function mountLanding(locale: Locale): HTMLElement {
  const messages = flatten(loadCatalog(locale));
  const host = document.createElement("div");
  host.innerHTML = renderToStaticMarkup(
    <>
      <Marquee />
      <Hero
        locale={locale}
        title={messages["landing.hero.title"]!}
        tagline={messages["landing.tagline"]!}
        ctaLabel={messages["landing.cta"]!}
        loginLabel={messages["landing.login"]!}
        aside={
          <HeroDemo
            locale={locale}
            labels={{
              alt: messages["landing.demo.alt"]!,
              passageLabel: messages["landing.demo.passageLabel"]!,
              saved: messages["landing.demo.saved"]!,
              pause: messages["landing.demo.pause"]!,
              play: messages["landing.demo.play"]!,
            }}
          />
        }
      />
    </>,
  );
  document.body.appendChild(host);
  return host;
}

function hasPausedAncestor(animation: gsap.core.Animation): boolean {
  let node: gsap.core.Animation | undefined = animation;
  while (node) {
    if (node.paused()) return true;
    node = node.parent ?? undefined;
  }
  return false;
}

/** The top-level animation (a direct child of the global timeline) that holds this one. */
function topLevel(animation: gsap.core.Animation): gsap.core.Animation {
  let node = animation;
  while (node.parent && node.parent !== gsap.globalTimeline) node = node.parent;
  return node;
}

/** Distinct elements in the page targeted by tweens that are moving or about to move. */
function movingTargets(): Set<Element> {
  const targets = new Set<Element>();
  const tweens = gsap.globalTimeline.getChildren(true, true, false) as gsap.core.Tween[];
  for (const tween of tweens) {
    if (hasPausedAncestor(tween)) continue;
    if (topLevel(tween).totalProgress() >= 1) continue;
    for (const target of tween.targets() as unknown[]) {
      if (target instanceof Element && document.body.contains(target)) targets.add(target);
    }
  }
  return targets;
}

function mountMotion() {
  const timelines: gsap.core.Timeline[] = [];
  const timeline = gsap.timeline.bind(gsap);
  vi.spyOn(gsap, "timeline").mockImplementation((vars) => {
    const tl = timeline(vars);
    timelines.push(tl);
    return tl;
  });
  const triggers = vi.spyOn(ScrollTrigger, "create");
  render(
    <>
      <HeroWordsMotion />
      <HeroDemoMotion />
      <MarqueeMotion />
      <MascotMotion />
    </>,
  );
  const demoTrigger = triggers.mock.calls[0]?.[0] as { onToggle?: (self: { isActive: boolean }) => void } | undefined;
  return { timelines, demoTrigger };
}

function describeTargets(host: HTMLElement, targets: Set<Element>) {
  const within = (selector: string) => [...targets].filter((t) => t.closest(selector) !== null);
  return {
    letters: [...targets].filter((t) => t.hasAttribute("data-hero-char") || t.hasAttribute("data-hero-word")),
    track: [...targets].filter((t) => t === host.querySelector("[data-marquee-track]")),
    mascot: within("[data-hero-mascot]"),
    demo: within("[data-demo-root]"),
  };
}

beforeEach(() => {
  installMotionStubs();
  setReducedMotion(false);
  vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
});

afterEach(() => {
  cleanup();
  document.body.innerHTML = "";
  vi.restoreAllMocks();
  vi.useRealTimers();
});

describe.each(LOCALES)("hero animated node budget (G-06-3) [%s]", (locale) => {
  it(`moves at most ${PHASE_1_MAX} nodes before the entrance: letters and bubbles only`, () => {
    const host = mountLanding(locale);
    vi.spyOn(performance, "now").mockReturnValue(100);
    mountMotion();

    const targets = movingTargets();
    const parts = describeTargets(host, targets);
    expect(parts.letters.length).toBeGreaterThan(0);
    expect(host.querySelectorAll("[data-hero-bubble]")).toHaveLength(5);
    expect(targets.size).toBeLessThanOrEqual(PHASE_1_MAX);
    expect(parts.track).toEqual([]);
    expect(parts.mascot).toEqual([]);
    expect(parts.demo).toEqual([]);
  });

  it(`moves at most ${PHASE_2_MAX} nodes after the entrance, and no hero letter`, () => {
    const host = mountLanding(locale);
    vi.spyOn(performance, "now").mockReturnValue(100);
    const { timelines, demoTrigger } = mountMotion();

    const letterTimeline = timelines.find((tl) =>
      (tl.getChildren(false, true, false) as gsap.core.Tween[]).some((tween) =>
        // vi splits the title by whole words (data-hero-word), en and zh by code point (data-hero-char).
        (tween.targets() as Element[]).some(
          (t) => t instanceof Element && (t.hasAttribute("data-hero-char") || t.hasAttribute("data-hero-word")),
        ),
      ),
    );
    expect(letterTimeline).toBeDefined();
    // Finishing the letter timeline fires its onComplete: data-entrance="done" and the event.
    act(() => {
      letterTimeline!.progress(1);
    });
    expect(host.querySelector("h1")!.dataset.entrance).toBe("done");
    // The demo is in view, so its loop really plays (the count is not vacuous).
    expect(demoTrigger?.onToggle).toBeDefined();
    act(() => demoTrigger!.onToggle!({ isActive: true }));

    const targets = movingTargets();
    const parts = describeTargets(host, targets);
    expect(parts.letters).toEqual([]);
    expect(parts.track).toHaveLength(1);
    expect(parts.mascot.length).toBeGreaterThan(0);
    expect(parts.demo.length).toBeGreaterThan(0);
    expect(parts.demo.length).toBeLessThanOrEqual(20);
    expect(targets.size).toBeLessThanOrEqual(PHASE_2_MAX);
  });

  it(`moves at most ${PHASE_2_MAX} nodes from the first frame when the module starts late`, () => {
    const host = mountLanding(locale);
    vi.spyOn(performance, "now").mockReturnValue(60_000);
    const { demoTrigger } = mountMotion();
    act(() => demoTrigger?.onToggle?.({ isActive: true }));

    expect(host.querySelector("h1")!.dataset.entrance).toBe("done");
    const targets = movingTargets();
    const parts = describeTargets(host, targets);
    expect(parts.letters).toEqual([]);
    expect(parts.track).toHaveLength(1);
    expect(targets.size).toBeLessThanOrEqual(PHASE_2_MAX);
  });
});

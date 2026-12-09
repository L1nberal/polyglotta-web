// @vitest-environment jsdom
import { act, cleanup, render } from "@testing-library/react";
import { gsap } from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { FeatureGrid } from "@/features/landing/FeatureGrid";
import { Hero } from "@/features/landing/Hero";
import { HeroDemo } from "@/features/landing/HeroDemo";
import { HowItWorks } from "@/features/landing/HowItWorks";
import { HowScenes } from "@/features/landing/HowScenes";
import { flatten, loadCatalog } from "./helpers";
import { installMotionStubs, setReducedMotion, setViewport } from "./helpers-motion";

// gsap.registerPlugin(ScrollTrigger) reads window.matchMedia while a motion module is
// evaluated, so the stubs must exist before they are imported (Pitfall 9).
installMotionStubs();
const { default: SectionReveals } = await import("@/features/landing/SectionReveals");
const { default: ParallaxMotion } = await import("@/features/landing/ParallaxMotion");
const { default: HowSceneMotion } = await import("@/features/landing/HowSceneMotion");
const { default: HeroWordsMotion } = await import("@/features/landing/HeroWordsMotion");
const { default: HeroDemoMotion } = await import("@/features/landing/HeroDemoMotion");
const { default: HeroRideMotion } = await import("@/features/landing/HeroRideMotion");

const messages = flatten(loadCatalog("en"));
const features = ["meanings", "youtube", "collections", "srs", "languages"].map((key) => ({
  title: messages[`landing.features.${key}.title`],
  body: messages[`landing.features.${key}.body`],
}));
const steps = ["step1", "step2", "step3"].map((key) => ({
  title: messages[`landing.how.${key}.title`],
  body: messages[`landing.how.${key}.body`],
}));
const demoLabels = {
  alt: messages["landing.demo.alt"],
  passageLabel: messages["landing.demo.passageLabel"],
  saved: messages["landing.demo.saved"],
  pause: messages["landing.demo.pause"],
  play: messages["landing.demo.play"],
};

function parse(html: string): HTMLElement {
  const root = document.createElement("div");
  root.innerHTML = html;
  return root;
}

describe("feature grid", () => {
  const html = renderToStaticMarkup(<FeatureGrid title="What you get" features={features} />);
  const root = parse(html);
  const grid = root.querySelector("h2 + div") as HTMLElement;
  const cards = Array.from(grid.children) as HTMLElement[];

  it("sits on the violet band under one aria-hidden wave", () => {
    expect(html).toContain("bg-band-violet");
    const waves = root.querySelectorAll("[data-wave-band]");
    expect(waves).toHaveLength(1);
    expect(waves[0].getAttribute("aria-hidden")).toBe("true");
    expect(waves[0].getAttribute("data-wave-band")).toBe("band-violet");
  });

  it("has exactly five cards, each marked for reveal and none hidden in CSS", () => {
    expect(cards).toHaveLength(5);
    for (const card of cards) expect(card.hasAttribute("data-reveal")).toBe(true);
    expect(html).not.toContain("opacity-0");
  });

  it("gives every card an aria-hidden 48px chip in coral, violet, sun, teal, coral order", () => {
    const order = ["coral", "violet", "sun", "teal", "coral"];
    for (const [index, card] of cards.entries()) {
      const chip = card.querySelector('span[aria-hidden="true"].size-12') as HTMLElement;
      expect(chip).not.toBeNull();
      expect(chip.className).toContain("rounded-xl");
      expect(chip.className).toContain(`bg-${order[index]}-tint`);
      expect(chip.className).toContain(`text-${order[index]}-ink`);
      expect(chip.className).toContain("group-hover:rotate-6");
      expect(chip.className).toContain("group-hover:scale-110");
      expect(chip.querySelector("svg")?.getAttribute("aria-hidden")).toBe("true");
    }
  });

  it("lifts the cards with the pop ease and keeps them out of the tab order", () => {
    for (const card of cards) {
      expect(card.className).toContain("motion-safe:hover:-translate-y-1");
      expect(card.className).toContain("ease-(--ease-pop)");
      expect(card.className).toContain("p-6");
    }
    expect(root.querySelectorAll("a, button")).toHaveLength(0);
  });

  it("spans 2/2/2/3/3 tracks at lg and the fifth card spans both sm columns", () => {
    const lg = cards.map((card) => /lg:col-span-(\d)/.exec(card.className)?.[1]);
    expect(lg).toEqual(["2", "2", "2", "3", "3"]);
    expect(cards[4].className).toContain("sm:col-span-2");
    for (const card of cards.slice(0, 4)) expect(card.className).not.toContain("sm:col-span-2");
    expect(grid.className).toContain("sm:grid-cols-2");
    expect(grid.className).toContain("lg:grid-cols-6");
  });
});

function rect(top: number): DOMRect {
  return { top, bottom: top + 100, left: 0, right: 100, width: 100, height: 100, x: 0, y: top, toJSON: () => ({}) };
}

/**
 * jsdom has no layout: every rect is zero, which would put everything "on screen". Reveal
 * elements and the How it works section sit far below the 768px viewport unless they carry
 * data-onscreen.
 */
function mockLayout() {
  const original = Element.prototype.getBoundingClientRect;
  vi.spyOn(Element.prototype, "getBoundingClientRect").mockImplementation(function (this: Element) {
    if (this.hasAttribute("data-onscreen")) return rect(100);
    // The hero starts below the header and the strip, so the ride's "reader not past it" guard holds.
    if (this.hasAttribute("data-hero-pin")) return rect(96);
    if (this.hasAttribute("data-reveal") || this.hasAttribute("data-how-section")) return rect(2000);
    return original.call(this);
  });
}

function Cards({ extra = false }: { extra?: boolean }) {
  return (
    <>
      <HowItWorks title="How" steps={steps} />
      <FeatureGrid title="Features" features={features} />
      {extra ? <div data-reveal="" data-onscreen="" data-testid="on-screen" /> : null}
    </>
  );
}

const reveals = (root: ParentNode) => Array.from(root.querySelectorAll<HTMLElement>("[data-reveal]"));
const stepItems = (root: ParentNode) => Array.from(root.querySelectorAll<HTMLElement>("[data-how-section] ol > li"));
const featureCards = (root: ParentNode) => reveals(root).filter((element) => !element.closest("[data-how-section]"));
type BatchSpy = { mock: { calls: unknown[][] } };
const batchOptions = (spy: BatchSpy) =>
  spy.mock.calls[0]![1] as { onEnter: (elements: Element[], triggers: unknown[]) => void };
/** gsap.matchMedia ignores two changes less than 2ms apart. */
const settle = () => new Promise((resolve) => setTimeout(resolve, 10));

beforeEach(() => {
  installMotionStubs();
  setReducedMotion(false);
  mockLayout();
});

afterEach(() => {
  cleanup();
  ScrollTrigger.getAll().forEach((trigger) => trigger.kill());
  vi.restoreAllMocks();
});

describe("section reveals presets", () => {
  it("presets only the five feature cards while the pin query matches", () => {
    const { container } = render(
      <>
        <Cards />
        <SectionReveals />
      </>,
    );

    expect(featureCards(container)).toHaveLength(5);
    for (const card of featureCards(container)) {
      expect(card.style.opacity).toBe("0");
      expect(card.style.transform).toContain("translate");
    }
    for (const item of stepItems(container)) expect(item.style.cssText).toBe("");
  });

  it("tilts the below-the-fold cards alternately by 2.5 degrees, with a 32px drop and 0.96 scale (M8)", () => {
    const { container } = render(
      <>
        <Cards />
        <SectionReveals />
      </>,
    );

    featureCards(container).forEach((card, index) => {
      expect(Number(gsap.getProperty(card, "rotation"))).toBe(index % 2 ? 2.5 : -2.5);
      expect(Number(gsap.getProperty(card, "y"))).toBe(32);
      expect(Number(gsap.getProperty(card, "scale"))).toBe(0.96);
      expect(Number(gsap.getProperty(card, "opacity"))).toBe(0);
    });
  });

  it("leaves the step cards alone in the reverse load order (pinned scene first)", () => {
    const { container } = render(<HowItWorks title="How" steps={steps} scenes={HowScenes} />);
    render(<HowSceneMotion />);
    const grid = render(<FeatureGrid title="Features" features={features} />);
    render(<SectionReveals />);

    expect(container.querySelector<HTMLElement>("[data-how-section]")!.dataset.howMode).toBe("pinned");
    for (const item of stepItems(container)) expect(item.style.cssText).toBe("");
    expect(reveals(grid.container)).toHaveLength(5);
    for (const card of reveals(grid.container)) expect(card.style.opacity).toBe("0");
  });

  it("leaves the step cards alone when the reveals load first and the pin follows", () => {
    const { container } = render(<Cards />);
    render(<SectionReveals />);
    render(<HowSceneMotion />);

    for (const item of stepItems(container)) expect(item.style.cssText).toBe("");
    for (const card of featureCards(container)) expect(card.style.opacity).toBe("0");
  });

  it("presets all eight cards below the viewport when the pin query does not match", () => {
    setViewport({ width: 800, height: 768 });
    const { container } = render(
      <>
        <Cards />
        <SectionReveals />
      </>,
    );

    expect(reveals(container)).toHaveLength(8);
    for (const element of reveals(container)) {
      expect(element.style.opacity).toBe("0");
      expect(element.style.transform).toContain("translate");
    }
  });

  it("never presets an element that is already on screen", () => {
    setViewport({ width: 800, height: 768 });
    const { container, getByTestId } = render(
      <>
        <Cards extra />
        <SectionReveals />
      </>,
    );

    expect(getByTestId("on-screen").style.cssText).toBe("");
    expect(reveals(container).filter((element) => element.style.opacity === "0")).toHaveLength(8);
  });

  it("presets nothing and creates no batch under reduced motion", () => {
    setReducedMotion(true);
    const batchSpy = vi.spyOn(ScrollTrigger, "batch");
    const { container } = render(
      <>
        <Cards />
        <SectionReveals />
      </>,
    );

    expect(batchSpy).not.toHaveBeenCalled();
    for (const element of reveals(container)) expect(element.style.cssText).toBe("");
  });

  it("tweens only recorded elements to rest and leaves no inline transform or opacity", () => {
    setViewport({ width: 800, height: 768 });
    const batchSpy = vi.spyOn(ScrollTrigger, "batch");
    const { container, getByTestId } = render(
      <>
        <Cards extra />
        <SectionReveals />
      </>,
    );
    const all = [...reveals(container)];

    act(() => batchOptions(batchSpy).onEnter(all, []));
    const tweens = new Set(all.flatMap((element) => gsap.getTweensOf(element)));
    expect(tweens.size).toBeGreaterThan(0);
    expect(gsap.getTweensOf(getByTestId("on-screen"))).toHaveLength(0);
    for (const tween of tweens) {
      expect(tween.vars).toMatchObject({
        duration: 0.6,
        ease: "back.out(1.4)",
        stagger: 0.12,
        clearProps: "transform,opacity",
      });
      tween.progress(1);
    }

    for (const element of all) {
      expect(element.style.opacity).toBe("");
      expect(element.style.transform).toBe("");
    }
  });

  it("does not tween the pinned step cards when they fire", () => {
    const batchSpy = vi.spyOn(ScrollTrigger, "batch");
    const { container } = render(
      <>
        <Cards />
        <SectionReveals />
      </>,
    );

    act(() => batchOptions(batchSpy).onEnter(stepItems(container), []));

    for (const item of stepItems(container)) {
      expect(gsap.getTweensOf(item)).toHaveLength(0);
      expect(item.style.cssText).toBe("");
    }
  });

  it("re-runs the setup when the viewport drops below the pin breakpoint", async () => {
    const { container } = render(
      <>
        <Cards />
        <SectionReveals />
      </>,
    );
    expect(stepItems(container).every((item) => item.style.cssText === "")).toBe(true);

    await settle();
    act(() => setViewport({ width: 800, height: 768 }));

    expect(reveals(container).filter((element) => element.style.opacity === "0")).toHaveLength(8);

    await settle();
    act(() => setViewport({ width: 1024, height: 768 }));

    for (const item of stepItems(container)) expect(item.style.cssText).toBe("");
    expect(featureCards(container).every((card) => card.style.opacity === "0")).toBe(true);
  });
});

function HeroWithDemo() {
  return (
    <Hero
      locale="en"
      title={messages["landing.hero.title"]}
      tagline={messages["landing.tagline"]}
      ctaLabel={messages["landing.cta"]}
      loginLabel={messages["landing.login"]}
      aside={<HeroDemo locale="en" labels={demoLabels} />}
    />
  );
}

describe("parallax", () => {
  const page = (
    <>
      <HeroWithDemo />
      <HowItWorks title="How" steps={steps} />
      <FeatureGrid title="Features" features={features} />
      <ParallaxMotion />
    </>
  );

  it("marks eight aria-hidden wrappers and never a heading or text", () => {
    const { container } = render(page);
    const wrappers = Array.from(container.querySelectorAll("[data-parallax]"));

    expect(wrappers).toHaveLength(8);
    for (const wrapper of wrappers) {
      expect(wrapper.getAttribute("aria-hidden")).toBe("true");
      expect(wrapper.matches("h1, h2, h3, p")).toBe(false);
      expect(wrapper.querySelector("h1, h2, h3, p")).toBeNull();
    }
  });

  it("still finds both hero blob wrappers through the hero section (clip layer, G-06-3.5)", () => {
    const { container } = render(page);
    const hero = container.querySelector("section")!;
    const blobs = Array.from(hero.querySelectorAll("[data-parallax]")).filter((wrapper) =>
      wrapper.querySelector(":scope > svg"),
    );

    expect(blobs).toHaveLength(2);
    for (const blob of blobs) {
      expect(blob.closest("[data-hero-pin]")).not.toBeNull();
      expect(blob.closest('[aria-hidden="true"].overflow-clip')).not.toBeNull();
    }
  });

  it("creates one scrubbed trigger for the lower sections and none for the hero at 1024px wide (the ride owns the hero)", () => {
    const { container } = render(page);
    const triggers = ScrollTrigger.getAll();

    expect(triggers).toHaveLength(1);
    expect(triggers[0].vars.scrub).toBe(true);
    expect(triggers[0].vars.start).toBe("top bottom");
    expect(triggers[0].vars.end).toBe("bottom top");

    const hero = container.querySelector("section")!;
    const heroWrappers = Array.from(hero.querySelectorAll("[data-parallax]"));
    expect(heroWrappers).toHaveLength(7);
    for (const wrapper of heroWrappers) expect(gsap.getTweensOf(wrapper)).toHaveLength(0);
    const lower = Array.from(container.querySelectorAll("[data-parallax]")).filter((wrapper) => !hero.contains(wrapper));
    expect(lower).toHaveLength(1);
    expect(gsap.getTweensOf(lower[0])).toHaveLength(1);
  });

  it("creates nothing at 800px wide", () => {
    setViewport({ width: 800, height: 768 });
    render(page);

    expect(ScrollTrigger.getAll()).toHaveLength(0);
  });

  it("creates nothing under reduced motion", () => {
    setReducedMotion(true);
    render(page);

    expect(ScrollTrigger.getAll()).toHaveLength(0);
  });

  it("creates the triggers when the viewport grows past lg and removes them when it shrinks", async () => {
    setViewport({ width: 800, height: 768 });
    render(page);
    expect(ScrollTrigger.getAll()).toHaveLength(0);

    await settle();
    act(() => setViewport({ width: 1280, height: 768 }));
    expect(ScrollTrigger.getAll()).toHaveLength(1);

    await settle();
    act(() => setViewport({ width: 800, height: 768 }));
    expect(ScrollTrigger.getAll()).toHaveLength(0);
  });
});

describe("trigger budget", () => {
  it("keeps the whole landing at 12 ScrollTriggers or fewer at 1024 x 768, the reveal batch counted once", () => {
    setViewport({ width: 1024, height: 768 });
    render(
      <>
        <HeroWithDemo />
        <HowItWorks title="How" steps={steps} scenes={HowScenes} />
        <FeatureGrid title="Features" features={features} />
        <HeroWordsMotion />
        <HeroDemoMotion />
        <HowSceneMotion />
        <HeroRideMotion />
        <ParallaxMotion />
        <SectionReveals />
      </>,
    );
    const triggers = ScrollTrigger.getAll();
    // The hero ride (1) and the How scene (1) are both pinned at 1024 x 768; the hero has no parallax.
    expect(triggers.filter((trigger) => Boolean(trigger.vars.pin))).toHaveLength(2);
    const batched = triggers.filter((trigger) =>
      (trigger.trigger as Element | undefined)?.hasAttribute?.("data-reveal"),
    );
    const others = triggers.length - batched.length;

    expect(batched).toHaveLength(8);
    expect(others + 1).toBeLessThanOrEqual(12);
  });
});

// @vitest-environment jsdom
import { cleanup, render } from "@testing-library/react";
import { gsap } from "gsap";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { Button } from "@/components/ui/button";
import { Blob } from "@/features/illustration/Blob";
import { MarkerStroke } from "@/features/illustration/MarkerStroke";
import { WordBubble } from "@/features/illustration/WordBubble";
import { ILLUSTRATION_WORDS } from "@/features/illustration/illustration-words";
import { Hero } from "@/features/landing/Hero";
import { HeroDemo } from "@/features/landing/HeroDemo";
import { LOCALES, flatten, loadCatalog } from "./helpers";
import { installMotionStubs, setReducedMotion } from "./helpers-motion";

// Import the motion module only after the matchMedia stub exists (ScrollTrigger-style
// registration reads window.matchMedia at import time).
installMotionStubs();
const { default: HeroWordsMotion } = await import("@/features/landing/HeroWordsMotion");

// Bubble tweens may animate only these properties; every other vars key is tween
// configuration or bookkeeping GSAP adds itself.
const BUBBLE_ANIMATED_KEYS = new Set(["scale", "y"]);
const CONFIG_KEYS = new Set([
  "duration",
  "ease",
  "stagger",
  "clearProps",
  "parent",
  "overwrite",
  "delay",
  "immediateRender",
  "repeat",
  "yoyo",
  "runBackwards", // gsap.from() bookkeeping
]);

beforeEach(() => {
  installMotionStubs();
  setReducedMotion(false);
});

afterEach(() => {
  cleanup();
  document.body.innerHTML = "";
  vi.restoreAllMocks();
});

function parse(html: string): HTMLElement {
  const host = document.createElement("div");
  host.innerHTML = html;
  return host;
}

function heroHost(locale: (typeof LOCALES)[number]): HTMLElement {
  const messages = flatten(loadCatalog(locale));
  return parse(
    renderToStaticMarkup(
      <Hero
        locale={locale}
        title={messages["landing.hero.title"]!}
        tagline={messages["landing.tagline"]!}
        ctaLabel={messages["landing.cta"]!}
        loginLabel={messages["landing.login"]!}
      />,
    ),
  );
}

function buttonClass(variant?: "default" | "link" | "outline" | "ghost"): string {
  const host = parse(renderToStaticMarkup(<Button variant={variant}>x</Button>));
  return host.querySelector("button")!.className;
}

describe("Button skin (D-21, D-35)", () => {
  it("has the moderate rounded-lg corner with the 80% indigo focus ring", () => {
    const className = buttonClass();
    expect(className).toContain("rounded-lg");
    expect(className).not.toContain("rounded-full");
    expect(className).toContain("focus-visible:ring-ring/80");
    expect(className).not.toContain("ring-ring/50");
  });

  it("hovers to the primary-hover token, never to 80% opacity", () => {
    const className = buttonClass("default");
    expect(className).toContain("hover:bg-primary-hover");
    expect(className).not.toContain("hover:bg-primary/80");
  });

  it("uses the warm accent hover on outline and ghost and indigo on link", () => {
    expect(buttonClass("outline")).toContain("hover:bg-accent");
    expect(buttonClass("outline")).toContain("border-input");
    expect(buttonClass("ghost")).toContain("hover:bg-accent");
    expect(buttonClass("link")).toContain("text-primary");
    expect(buttonClass("link")).toContain("hover:text-primary-hover");
    expect(buttonClass("link")).not.toContain("text-coral-ink");
  });

  it("offsets the focus ring on the filled indigo button only (D-26)", () => {
    expect(buttonClass("default")).toContain("focus-visible:ring-offset-2");
    expect(buttonClass("outline")).not.toContain("ring-offset-2");
    expect(buttonClass("ghost")).not.toContain("ring-offset-2");
  });

  it("keeps its data attributes and padding steps", () => {
    const host = parse(renderToStaticMarkup(<Button size="lg">x</Button>));
    const button = host.querySelector("button")!;
    expect(button.getAttribute("data-slot")).toBe("button");
    expect(button.getAttribute("data-variant")).toBe("default");
    expect(button.getAttribute("data-size")).toBe("lg");
    expect(button.className).toContain("px-6");
  });
});

describe("decorative illustration primitives", () => {
  it("MarkerStroke is an aria-hidden, unfocusable svg with no text, role or raster", () => {
    const host = parse(renderToStaticMarkup(<MarkerStroke />));
    const svg = host.querySelector("svg")!;
    expect(svg.getAttribute("aria-hidden")).toBe("true");
    expect(svg.getAttribute("focusable")).toBe("false");
    expect(svg.hasAttribute("role")).toBe(false);
    expect(svg.getAttribute("class")).toContain("pointer-events-none");
    expect(svg.getAttribute("class")).toContain("motion-safe:animate-marker-draw");
    expect(host.textContent).toBe("");
    expect(host.querySelector("image, img, foreignObject")).toBeNull();
  });

  it("MarkerStroke is a 14px stroke drawn at least 1 unit inside its 100 x 14 box (D-28 #2)", () => {
    const host = parse(renderToStaticMarkup(<MarkerStroke />));
    const svg = host.querySelector("svg")!;
    expect(svg.getAttribute("viewBox")).toBe("0 0 100 14");
    expect(svg.getAttribute("preserveAspectRatio")).toBe("none");
    const classes = svg.getAttribute("class")!.split(/\s+/);
    expect(classes).toContain("h-3.5");
    expect(classes).toContain("overflow-visible");
    expect(classes).toContain("fill-sun");

    const d = host.querySelector("path")!.getAttribute("d")!;
    // Every command is absolute (upper case), so the numbers read as x, y pairs.
    expect(d).not.toMatch(/[a-y]/);
    const numbers = (d.match(/-?\d+(\.\d+)?/g) ?? []).map(Number);
    expect(numbers.length).toBeGreaterThan(0);
    expect(numbers.length % 2).toBe(0);
    for (let i = 0; i < numbers.length; i += 2) {
      const [x, y] = [numbers[i]!, numbers[i + 1]!];
      expect(x).toBeGreaterThanOrEqual(1);
      expect(x).toBeLessThanOrEqual(99);
      expect(y).toBeGreaterThanOrEqual(1);
      expect(y).toBeLessThanOrEqual(13);
    }
  });

  it("MarkerStroke keeps the caller's height override (auth title marker)", () => {
    const host = parse(renderToStaticMarkup(<MarkerStroke className="h-2" />));
    const classes = host.querySelector("svg")!.getAttribute("class")!.split(/\s+/);
    expect(classes).toContain("h-2");
    expect(classes).not.toContain("h-3.5");
  });

  it("Blob is an aria-hidden, unfocusable svg with explicit size and no text", () => {
    const host = parse(renderToStaticMarkup(<Blob tint="violet" size={320} />));
    const svg = host.querySelector("svg")!;
    expect(svg.getAttribute("aria-hidden")).toBe("true");
    expect(svg.getAttribute("focusable")).toBe("false");
    expect(svg.hasAttribute("role")).toBe(false);
    expect(svg.getAttribute("width")).toBe("320");
    expect(svg.getAttribute("height")).toBe("320");
    expect(svg.getAttribute("class")).toContain("fill-violet-tint");
    expect(host.textContent).toBe("");
  });
});

describe("hero decoration (server render)", () => {
  for (const locale of LOCALES) {
    it(`has the marker inside the accent word and two blob wrappers in ${locale}`, () => {
      const host = heroHost(locale);

      const accent = host.querySelectorAll("[data-hero-accent]");
      expect(accent).toHaveLength(1);
      const markers = accent[0]!.querySelectorAll('svg[aria-hidden="true"]');
      expect(markers).toHaveLength(1);
      expect(markers[0]!.getAttribute("class")).toContain("motion-safe:animate-marker-draw");

      const blobWrappers = Array.from(host.querySelectorAll('[aria-hidden="true"][data-parallax]')).filter(
        (wrapper) => wrapper.querySelector(":scope > svg"),
      );
      expect(blobWrappers).toHaveLength(2);

      const title = flatten(loadCatalog(locale))["landing.hero.title"]!;
      expect(host.querySelector("h1")!.textContent).toBe(title);
      expect(host.querySelector("section")!.className).toContain("isolate");
    });

    it(`keeps the blobs in one clip layer out from behind the text and centres the demo wrapper in ${locale} (G-06-3.5)`, () => {
      const host = heroHost(locale);
      const section = host.querySelector("section")!;

      // Only the x axis is clipped: the hero mascot and the ride (06-41, 06-43) need vertical room.
      const sectionClasses = section.className.split(/\s+/);
      expect(sectionClasses).toContain("overflow-x-clip");
      expect(sectionClasses).not.toContain("overflow-y-clip");
      expect(sectionClasses).not.toContain("overflow-hidden");
      expect(sectionClasses).not.toContain("overflow-clip");

      // The hero-fit first screen lives on a full-width, margin-free pin wrapper.
      const pin = section.querySelector<HTMLElement>("[data-hero-pin]")!;
      expect(pin).not.toBeNull();
      expect(pin.parentElement).toBe(section);
      const pinClasses = pin.className.split(/\s+/);
      for (const cls of [
        "relative",
        "w-full",
        "hero-fit:flex",
        "hero-fit:min-h-[calc(100svh-6rem)]",
        "hero-fit:items-center",
      ]) {
        expect(pinClasses).toContain(cls);
      }
      expect(pinClasses.some((cls) => /^(-?m[xytblr]?-|max-w-)/.test(cls))).toBe(false);

      // The content container is a child of the pin wrapper and holds the new grid.
      const container = Array.from(pin.children).find((child) =>
        child.className.split(/\s+/).includes("max-w-6xl"),
      )!;
      expect(container).toBeDefined();
      expect(container.className).toMatch(/(^|\s)relative(\s|$)/);
      const grid = container.querySelector(":scope > .grid")!;
      expect(grid.className.split(/\s+/)).toContain("lg:grid-cols-[minmax(0,1.25fr)_minmax(0,1fr)]");
      expect(grid.contains(host.querySelector("h1"))).toBe(true);

      const blobWrappers = Array.from(host.querySelectorAll('[aria-hidden="true"][data-parallax]')).filter(
        (wrapper) => wrapper.querySelector(":scope > svg"),
      );
      expect(blobWrappers).toHaveLength(2);

      // Both blob wrappers share one aria-hidden clip layer inside the pin wrapper.
      const clipLayer = blobWrappers[0]!.parentElement!.parentElement!;
      expect(blobWrappers[1]!.parentElement!.parentElement).toBe(clipLayer);
      expect(clipLayer.parentElement).toBe(pin);
      expect(clipLayer.getAttribute("aria-hidden")).toBe("true");
      const clipClasses = clipLayer.className.split(/\s+/);
      for (const cls of ["pointer-events-none", "absolute", "inset-0", "-z-10", "overflow-clip"]) {
        expect(clipClasses).toContain(cls);
      }
      // The layer fades out over its bottom 80px, so the coral blob is never cut flat at the
      // hero's bottom edge (follow-up #3); the mask is on the layer, not on a parallax wrapper.
      expect(clipClasses).toContain("mask-[linear-gradient(to_bottom,#000_calc(100%-5rem),transparent)]");
      expect(container.contains(clipLayer)).toBe(false);

      for (const wrapper of blobWrappers) {
        expect(wrapper.getAttribute("class")).not.toMatch(/(^|\s)-top-/);
        expect(wrapper.getAttribute("class")).toContain("pointer-events-none");
      }
      const [coral, violet] = blobWrappers as [Element, Element];
      expect(coral.querySelector("svg")!.getAttribute("class")).toContain("coral");
      const coralClasses = coral.getAttribute("class")!.split(/\s+/);
      for (const cls of ["absolute", "-left-24", "-bottom-12"]) expect(coralClasses).toContain(cls);
      const violetClasses = violet.getAttribute("class")!.split(/\s+/);
      for (const cls of ["absolute", "-right-20", "bottom-8", "lg:-right-16", "lg:bottom-auto", "lg:top-10"]) {
        expect(violetClasses).toContain(cls);
      }

      const bubbleParents = new Set(
        Array.from(host.querySelectorAll("[data-hero-bubble]")).map(
          (bubble) => bubble.parentElement!.parentElement!,
        ),
      );
      expect(bubbleParents.size).toBe(1);
      // Bubbles hang in front of the z-10 demo card, never half hidden behind its edge (follow-up #2).
      for (const bubble of Array.from(host.querySelectorAll("[data-hero-bubble]"))) {
        const wrapperClasses = bubble.parentElement!.className.split(/\s+/);
        expect(wrapperClasses).toContain("z-20");
        expect(wrapperClasses).not.toContain("z-10");
      }
      const aside = [...bubbleParents][0]!;
      const asideClasses = aside.className.split(/\s+/);
      expect(asideClasses).toContain("mx-auto");
      expect(asideClasses).toContain("max-w-xl");
      expect(asideClasses).toContain("lg:max-w-none");
    });
  }

  for (const locale of LOCALES) {
    it(`peeks the 112px hero mascot above the demo from lg and marks the signup CTA in ${locale} (D-37 M3)`, () => {
      const host = heroHost(locale);

      const mascots = host.querySelectorAll<HTMLElement>("[data-hero-mascot]");
      expect(mascots).toHaveLength(1);
      const mascot = mascots[0]!;
      expect(mascot.getAttribute("aria-hidden")).toBe("true");
      expect(mascot.hasAttribute("data-parallax")).toBe(false);
      const classes = mascot.className.split(/\s+/);
      // 60px above the card: the eyes clear its edge, the smile stays behind it (follow-up #6).
      for (const cls of ["pointer-events-none", "absolute", "-top-15", "left-8", "z-0", "hidden", "lg:block"]) {
        expect(classes).toContain(cls);
      }

      // Two static paws grip the card's top edge in front of it, so the cut reads as a peek.
      // They are a sibling (the mascot's z-0 wrapper is its own stacking context), aria-hidden,
      // never focusable, never moved by a parallax wrapper.
      const paws = host.querySelectorAll<HTMLElement>("[data-hero-mascot-paws]");
      expect(paws).toHaveLength(1);
      const paw = paws[0]!;
      expect(paw.getAttribute("aria-hidden")).toBe("true");
      expect(paw.hasAttribute("data-parallax")).toBe(false);
      expect(mascot.contains(paw)).toBe(false);
      expect(paw.previousElementSibling).toBe(mascot);
      const pawClasses = paw.className.split(/\s+/);
      for (const cls of ["pointer-events-none", "absolute", "-top-2", "left-8", "z-20", "hidden", "lg:block"]) {
        expect(pawClasses).toContain(cls);
      }
      const pawSvg = paw.querySelector(":scope > svg")!;
      expect(pawSvg.getAttribute("aria-hidden")).toBe("true");
      expect(pawSvg.getAttribute("focusable")).toBe("false");
      expect(pawSvg.querySelectorAll("rect")).toHaveLength(2);
      expect(paw.querySelector("a, button, input, [tabindex]")).toBeNull();
      expect(paw.textContent).toBe("");

      const svg = mascot.querySelector(":scope > svg")!;
      expect(svg.getAttribute("width")).toBe("112");
      expect(svg.getAttribute("height")).toBe("112");
      expect(svg.getAttribute("data-mascot-mood")).toBe("hello");
      expect(svg.querySelectorAll("[data-mascot-part]")).toHaveLength(12);

      // It sits in the aside wrapper, before the bubbles, and never inside the text column.
      const aside = host.querySelector("[data-hero-bubble]")!.parentElement!.parentElement!;
      expect(mascot.parentElement).toBe(aside);
      expect(aside.firstElementChild).toBe(mascot);
      expect(mascot.contains(host.querySelector("h1"))).toBe(false);
      expect(host.querySelector("h1")!.parentElement!.contains(mascot)).toBe(false);

      const ctas = host.querySelectorAll<HTMLAnchorElement>("a[data-hero-cta]");
      expect(ctas).toHaveLength(1);
      expect(ctas[0]!.getAttribute("href")).toBe(`/${locale}/signup`);
    });
  }

  it("lets the demo Card fill the centred wrapper (no width cap of its own, G-06-2 R2)", () => {
    const messages = flatten(loadCatalog("en"));
    const host = parse(
      renderToStaticMarkup(
        <HeroDemo
          locale="en"
          labels={{
            alt: messages["landing.demo.alt"]!,
            passageLabel: messages["landing.demo.passageLabel"]!,
            saved: messages["landing.demo.saved"]!,
            pause: messages["landing.demo.pause"]!,
            play: messages["landing.demo.play"]!,
          }}
        />,
      ),
    );
    const classes = host.querySelector("[data-demo-root]")!.className.split(/\s+/);
    expect(classes).toContain("max-w-none");
    expect(classes).toContain("min-h-75");
    expect(classes.filter((cls) => /(^|:)max-w-/.test(cls))).toEqual(["max-w-none"]);
  });
});

describe("WordBubble", () => {
  it("is an aria-hidden pill with its word and lang, a tail svg and no role", () => {
    const host = parse(renderToStaticMarkup(<WordBubble tint="sun" word="xin chào" lang="vi" />));
    const root = host.firstElementChild!;
    expect(root.getAttribute("aria-hidden")).toBe("true");
    expect(root.getAttribute("class")).toContain("pointer-events-none");
    expect(root.getAttribute("class")).toContain("h-10");
    expect(root.hasAttribute("role")).toBe(false);
    const word = root.querySelector("[lang]")!;
    expect(word.getAttribute("lang")).toBe("vi");
    expect(word.textContent).toBe("xin chào");
    const svg = root.querySelector("svg")!;
    expect(svg.getAttribute("aria-hidden")).toBe("true");
    expect(svg.getAttribute("focusable")).toBe("false");
  });

  it("renders two text bars and no text without a word", () => {
    const host = parse(renderToStaticMarkup(<WordBubble tint="teal" height={48} />));
    expect(host.textContent).toBe("");
    expect(host.firstElementChild!.getAttribute("class")).toContain("h-12");
    // D-35: the bubble is rounded-xl and its two text bars rounded-sm; nothing is a pill.
    expect(host.querySelectorAll("span.rounded-xl")).toHaveLength(1);
    expect(host.querySelectorAll("span.rounded-sm")).toHaveLength(2);
    expect(host.querySelectorAll(".rounded-full")).toHaveLength(0);
  });
});

describe("hero bubbles (server render)", () => {
  for (const locale of LOCALES) {
    it(`has five bubbles in aria-hidden parallax wrappers and 7 wrappers in total in ${locale}`, () => {
      const host = heroHost(locale);

      const bubbles = Array.from(host.querySelectorAll("[data-hero-bubble]"));
      expect(bubbles).toHaveLength(5);
      bubbles.forEach((bubble, index) => {
        const wrapper = bubble.parentElement!;
        expect(wrapper.getAttribute("aria-hidden")).toBe("true");
        expect(wrapper.hasAttribute("data-parallax")).toBe(true);
        const depth = Number(wrapper.getAttribute("data-parallax"));
        expect(depth).toBeGreaterThanOrEqual(0.1);
        expect(depth).toBeLessThanOrEqual(0.35);
        const word = bubble.querySelector("[lang]")!;
        expect(word.getAttribute("lang")).toBe(ILLUSTRATION_WORDS[index]!.lang);
        expect(word.textContent).toBe(ILLUSTRATION_WORDS[index]!.text);
      });

      expect(host.querySelectorAll("[data-parallax]")).toHaveLength(7);
    });
  }

  it("shows two bubbles below lg and keeps the other three lg-only", () => {
    const wrappers = Array.from(heroHost("en").querySelectorAll("[data-hero-bubble]")).map(
      (bubble) => bubble.parentElement!.getAttribute("class")!,
    );
    expect(wrappers.filter((cls) => !/(^| )hidden( |$)/.test(cls))).toHaveLength(2);
    expect(wrappers.filter((cls) => /(^| )hidden lg:block( |$)/.test(cls))).toHaveLength(3);
  });
});

describe("HeroWordsMotion bubbles", () => {
  function mountHero(locale: (typeof LOCALES)[number]): HTMLElement {
    const host = heroHost(locale);
    document.body.appendChild(host);
    return host;
  }

  function spyTimelines() {
    const timelines: gsap.core.Timeline[] = [];
    const original = gsap.timeline.bind(gsap);
    vi.spyOn(gsap, "timeline").mockImplementation((vars) => {
      const tl = original(vars);
      timelines.push(tl);
      return tl;
    });
    return timelines;
  }

  function bubbleTimelines(timelines: gsap.core.Timeline[]): gsap.core.Timeline[] {
    return timelines.filter((tl) =>
      (tl.getChildren(false, true, false) as gsap.core.Tween[]).some((tween) =>
        (tween.targets() as Element[]).some((target) => target.hasAttribute("data-hero-bubble")),
      ),
    );
  }

  it("pops then floats the inner bubbles with transform-only tweens that end within 5 seconds", () => {
    const host = mountHero("en");
    const timelines = spyTimelines();
    render(<HeroWordsMotion />);

    const found = bubbleTimelines(timelines);
    expect(found).toHaveLength(1);
    const timeline = found[0]!;
    expect(timeline.totalDuration()).toBeLessThanOrEqual(5);

    const bubbles = Array.from(host.querySelectorAll("[data-hero-bubble]"));
    const tweens = timeline.getChildren(false, true, false) as gsap.core.Tween[];
    expect(tweens).toHaveLength(2);
    for (const tween of tweens) {
      expect(tween.targets()).toEqual(bubbles);
      const keys = Object.keys(tween.vars);
      for (const key of keys.filter((k) => !CONFIG_KEYS.has(k))) {
        expect(BUBBLE_ANIMATED_KEYS.has(key), `unexpected animated key ${key}`).toBe(true);
      }
      expect(keys).not.toContain("opacity");
      expect(keys).not.toContain("autoAlpha");
      expect(keys).not.toContain("visibility");
      // Never the parallax wrapper: the wrapper belongs to the scroll scene.
      for (const target of tween.targets() as Element[]) {
        expect(target.hasAttribute("data-parallax")).toBe(false);
      }
    }

    const [pop, float] = tweens as [gsap.core.Tween, gsap.core.Tween];
    expect(pop.vars.scale).toBe(0.8);
    expect(pop.vars.duration).toBe(0.5);
    expect(pop.vars.ease).toBe("back.out(2)");
    expect(pop.vars.stagger).toBe(0.08);
    expect(float.vars.y).toBe(-8);
    expect(float.vars.duration).toBe(0.9);
    expect(float.vars.ease).toBe("sine.inOut");
    expect(float.vars.repeat).toBe(3);
    expect(float.vars.yoyo).toBe(true);
  });

  it("starts the bubbles even when the hop is skipped as late", () => {
    mountHero("en");
    const timelines = spyTimelines();
    vi.spyOn(performance, "now").mockReturnValue(60_000);
    render(<HeroWordsMotion />);
    expect(bubbleTimelines(timelines)).toHaveLength(1);
  });

  it("creates no bubble tween under reduced motion", () => {
    setReducedMotion(true);
    mountHero("en");
    const timelines = spyTimelines();
    render(<HeroWordsMotion />);
    expect(timelines).toHaveLength(0);
    expect(bubbleTimelines(timelines)).toHaveLength(0);
  });
});

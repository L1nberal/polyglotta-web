// @vitest-environment jsdom
import { act, cleanup, render } from "@testing-library/react";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { HowItWorks } from "@/features/landing/HowItWorks";
import { HowScenes } from "@/features/landing/HowScenes";
import { PARALLAX_QUERY, PIN_QUERY } from "@/features/landing/demo-motion";
import { flatten, loadCatalog } from "./helpers";
import { installMotionStubs, setReducedMotion, setViewport } from "./helpers-motion";

// gsap.registerPlugin(ScrollTrigger) reads window.matchMedia while the motion module is
// evaluated, so the stubs must exist before it is imported (Pitfall 9).
installMotionStubs();
const { default: HowSceneMotion } = await import("@/features/landing/HowSceneMotion");

const messages = flatten(loadCatalog("en"));
const steps = ["step1", "step2", "step3"].map((key) => ({
  title: messages[`landing.how.${key}.title`],
  body: messages[`landing.how.${key}.body`],
}));

function parse(html: string): HTMLElement {
  const root = document.createElement("div");
  root.innerHTML = html;
  return root;
}

describe("How it works cards and scene tiles", () => {
  for (const withScenes of [false, true]) {
    describe(withScenes ? "with scenes" : "without scenes", () => {
      const html = renderToStaticMarkup(
        <HowItWorks title="How" steps={steps} scenes={withScenes ? HowScenes : undefined} />,
      );
      const root = parse(html);

      it("keeps one ol, one h2, three data-reveal items, no link and no opacity-0", () => {
        expect(root.querySelectorAll("ol")).toHaveLength(1);
        expect(root.querySelectorAll("h2")).toHaveLength(1);
        expect(html.match(/data-reveal/g)).toHaveLength(3);
        expect(root.querySelectorAll("a")).toHaveLength(0);
        expect(html).not.toContain("opacity-0");
      });

      it("sits on the sky band under one aria-hidden wave", () => {
        expect(html).toContain("bg-band-sky");
        const waves = root.querySelectorAll("[data-wave-band]");
        expect(waves).toHaveLength(1);
        expect(waves[0].getAttribute("aria-hidden")).toBe("true");
        expect(root.querySelector("[data-how-pin]")).not.toBeNull();
      });

      it("pins a full-width, margin-free wrapper whose first child is the centred container", () => {
        // G-06-2 Fix R3: pinning the centred container froze its auto margin after a resize.
        const pin = root.querySelector<HTMLElement>("[data-how-pin]")!;
        const pinClasses = pin.className.split(/\s+/);
        expect(pinClasses).toContain("w-full");
        expect(pinClasses.some((token) => /(^|:)mx-auto$/.test(token))).toBe(false);
        expect(pinClasses.some((token) => /(^|:)max-w-/.test(token))).toBe(false);
        expect(pinClasses.some((token) => /(^|:)(px|pl|pr|ps|pe)-/.test(token))).toBe(false);
        // G-06-3 M7: natural height in both modes, so no tall empty band floats the content.
        expect(pin.className).not.toContain("min-h-svh");
        expect(pinClasses.some((token) => /(^|:)min-h-/.test(token))).toBe(false);
        expect(pinClasses.some((token) => /(^|:)items-center$/.test(token))).toBe(false);
        expect(pinClasses.some((token) => /(^|:)(flex|grid)$/.test(token))).toBe(false);

        const container = pin.firstElementChild as HTMLElement;
        const containerClasses = container.className.split(/\s+/);
        for (const token of ["mx-auto", "w-full", "max-w-6xl", "px-4", "sm:px-6", "py-16"]) {
          expect(containerClasses).toContain(token);
        }
        expect(container.querySelector("h2")).not.toBeNull();
        expect(container.querySelector("ol")).not.toBeNull();
        // No padding change when pinned: the container keeps py-16 in both modes.
        expect(containerClasses.some((token) => /^group-data-.*:p[xy]?-/.test(token))).toBe(false);
      });

      it("highlights the active step with the accent token, not the sun tint", () => {
        const layers = Array.from(root.querySelectorAll<HTMLElement>("[data-how-active]"));
        expect(layers).toHaveLength(3);
        for (const layer of layers) {
          expect(layer.className.split(/\s+/)).toContain("bg-accent");
          expect(layer.className).not.toContain("bg-sun-tint");
        }
      });

      it("lets both pinned columns shrink: minmax(0, …) tracks and a min-w-0 list column", () => {
        // G-06-2 Fix R3 item 2: neither column can push the other out of the container.
        const list = root.querySelector<HTMLElement>("ol")!.parentElement!;
        expect(list.className.split(/\s+/)).toContain("min-w-0");
        const grid = list.parentElement!;
        expect(grid.className.split(/\s+/)).toContain(
          "group-data-[how-mode=pinned]/how:grid-cols-[minmax(0,5fr)_minmax(0,6fr)]",
        );
        if (withScenes) {
          const stage = root.querySelector<HTMLElement>("[data-how-stage]")!;
          expect(stage.parentElement).toBe(grid);
          expect(stage.className.split(/\s+/)).toContain("min-w-0");
        }
      });

      it("hides the step number from assistive technology", () => {
        const items = Array.from(root.querySelectorAll("ol > li"));
        expect(items).toHaveLength(3);
        for (const [index, item] of items.entries()) {
          const circle = item.querySelector('span[aria-hidden="true"].size-8');
          expect(circle?.textContent).toBe(String(index + 1));
        }
      });
    });
  }

  it("renders the cards without tiles or stage when scenes is absent", () => {
    const root = parse(renderToStaticMarkup(<HowItWorks title="How" steps={steps} />));

    expect(root.querySelectorAll("[data-how-tile]")).toHaveLength(0);
    expect(root.querySelector("[data-how-stage]")).toBeNull();
  });

  it("renders three tinted tiles and a text-free, unfocusable stage with scenes", () => {
    const root = parse(renderToStaticMarkup(<HowItWorks title="How" steps={steps} scenes={HowScenes} />));

    const tiles = Array.from(root.querySelectorAll("[data-how-tile]"));
    expect(tiles).toHaveLength(3);
    expect(tiles.map((tile) => tile.className.match(/bg-(teal|violet|sun)-tint/)?.[0])).toEqual([
      "bg-teal-tint",
      "bg-violet-tint",
      "bg-sun-tint",
    ]);
    for (const tile of tiles) expect(tile.getAttribute("aria-hidden")).toBe("true");

    const stage = root.querySelector("[data-how-stage]");
    expect(stage?.getAttribute("aria-hidden")).toBe("true");
    expect(Array.from(stage!.querySelectorAll("[data-how-scene]")).map((s) => s.getAttribute("data-how-scene"))).toEqual(
      ["paste", "pick", "study"],
    );
    expect(stage!.children).toHaveLength(3);
    expect(stage!.querySelector("a, button, input, select, textarea, [tabindex]")).toBeNull();
    expect(stage!.textContent).toBe("");
  });
});

const pinned = () => ScrollTrigger.getAll().filter((trigger) => Boolean(trigger.vars.pin));

function rect(top: number, height: number): DOMRect {
  return { top, bottom: top + height, left: 0, right: 1024, width: 1024, height, x: 0, y: top, toJSON: () => ({}) };
}

/** `pinTop` stubs the pin wrapper's own rect (natural height 472px); omitted, it keeps jsdom's empty one. */
function mountSection(top: number, pinTop?: number) {
  const view = render(<HowItWorks title="How" steps={steps} scenes={HowScenes} />);
  const section = view.container.querySelector<HTMLElement>("[data-how-section]")!;
  section.getBoundingClientRect = () => rect(top, 800);
  if (pinTop !== undefined) {
    view.container.querySelector<HTMLElement>("[data-how-pin]")!.getBoundingClientRect = () => rect(pinTop, 472);
  }
  render(<HowSceneMotion />);
  return section;
}

describe("pinned How it works scene", () => {
  beforeEach(() => {
    installMotionStubs();
    setReducedMotion(false);
  });

  afterEach(() => {
    cleanup();
    ScrollTrigger.getAll().forEach((trigger) => trigger.kill());
  });

  it("shares the pin and parallax queries with the stubbed matchMedia", () => {
    expect(window.matchMedia(PIN_QUERY).matches).toBe(true);
    expect(window.matchMedia(PARALLAX_QUERY).matches).toBe(true);
    act(() => setViewport({ width: 1024, height: 600 }));
    expect(window.matchMedia(PIN_QUERY).matches).toBe(false);
    expect(window.matchMedia(PARALLAX_QUERY).matches).toBe(true);
    act(() => setViewport({ width: 800, height: 768 }));
    expect(window.matchMedia(PARALLAX_QUERY).matches).toBe(false);
  });

  it("pins once and sets data-how-mode when the section is still below the viewport", () => {
    const section = mountSection(600);

    expect(pinned()).toHaveLength(1);
    const trigger = pinned()[0];
    expect(trigger.vars).toMatchObject({ pin: true, start: "center center", end: "+=1500", scrub: 0.6, anticipatePin: 1, invalidateOnRefresh: true });
    expect(trigger.trigger).toBe(section.querySelector("[data-how-pin]"));
    expect(section.dataset.howMode).toBe("pinned");
  });

  it("pins when the pin wrapper's centre is still below the middle of the viewport", () => {
    // 768px tall viewport: centre 384. Wrapper 472px tall at 200 has its centre at 436.
    const section = mountSection(150, 200);

    expect(pinned()).toHaveLength(1);
    expect(section.dataset.howMode).toBe("pinned");
  });

  it("creates nothing when the pin point (wrapper centre at the viewport centre) is already behind the reader", () => {
    // The section top is below the viewport top, but the wrapper's centre (100 + 236 = 336) is above 384.
    const section = mountSection(50, 100);

    expect(pinned()).toHaveLength(0);
    expect(section.dataset.howMode).toBeUndefined();
  });

  it("creates nothing when the section is already at or above the top of the viewport", () => {
    const section = mountSection(0);

    expect(pinned()).toHaveLength(0);
    expect(section.dataset.howMode).toBeUndefined();
  });

  it("creates nothing under reduced motion", () => {
    setReducedMotion(true);
    const section = mountSection(600);

    expect(pinned()).toHaveLength(0);
    expect(section.dataset.howMode).toBeUndefined();
  });

  it("creates nothing on a short screen", () => {
    setViewport({ width: 1280, height: 600 });
    const section = mountSection(600);

    expect(pinned()).toHaveLength(0);
    expect(section.dataset.howMode).toBeUndefined();
  });

  for (const [label, change] of [
    ["the viewport drops below 1024px", () => setViewport({ width: 800, height: 768 })],
    ["reduced motion turns on", () => setReducedMotion(true)],
  ] as const) {
    it(`reverts the pin, the attribute and every inline style when ${label}`, async () => {
      const section = mountSection(600);
      expect(pinned()).toHaveLength(1);

      // gsap.matchMedia ignores two changes less than 2ms apart.
      await new Promise((resolve) => setTimeout(resolve, 10));
      act(() => change());

      expect(pinned()).toHaveLength(0);
      expect(section.dataset.howMode).toBeUndefined();
      for (const item of section.querySelectorAll<HTMLElement>("ol > li")) expect(item.style.cssText).toBe("");
      // The pin wrapper, its spacer and the pinned container carry no inline style any more.
      expect(section.querySelector(".pin-spacer")).toBeNull();
      expect(section.querySelector<HTMLElement>("[data-how-pin]")!.style.cssText).toBe("");
      // Animated parts end neutral: never left hidden, moved or scaled (jsdom re-serialises the
      // saved style, so neutral values may remain where a browser restores the attribute).
      for (const node of section.querySelectorAll<HTMLElement>(
        "[data-how-scene], [data-how-active], [data-how-progress], [data-how-part], [data-fan-card]",
      )) {
        expect(["", "1"]).toContain(node.style.opacity);
        expect(["", "none", "translate(0px)"]).toContain(node.style.transform);
        expect(node.style.scale).not.toMatch(/^0/);
      }
    });
  }

  it("never touches the step cards while pinned", () => {
    const section = mountSection(600);

    for (const item of section.querySelectorAll<HTMLElement>("ol > li")) expect(item.style.cssText).toBe("");
  });
});

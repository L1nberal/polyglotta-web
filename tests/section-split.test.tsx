// @vitest-environment jsdom
import { act, cleanup, render } from "@testing-library/react";
import { gsap } from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { SplitText } from "gsap/SplitText";
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative, sep } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi, type MockInstance } from "vitest";
import { installMotionStubs, setReducedMotion, setViewport } from "./helpers-motion";

/**
 * M5 section headline SplitText reveal (D-37, UI-SPEC G-06-3.4): SectionReveals splits only headings
 * still below the viewport when it starts, reveals them once at "top 88%" and reverts them to the
 * server text. SectionReveals registers ScrollTrigger on load, which reads window.matchMedia: stubs first.
 */
installMotionStubs();
const { default: SectionReveals } = await import("@/features/landing/SectionReveals");

const TITLE = "What you get";

function rect(top: number): DOMRect {
  return { top, bottom: top + 40, left: 0, right: 600, width: 600, height: 40, x: 0, y: top, toJSON: () => ({}) };
}

/** jsdom has no layout: a heading carrying data-below sits far below the 768px viewport, the rest at the top. */
function mockLayout() {
  const original = Element.prototype.getBoundingClientRect;
  vi.spyOn(Element.prototype, "getBoundingClientRect").mockImplementation(function (this: Element) {
    if (this.hasAttribute("data-below")) return rect(2000);
    return original.call(this);
  });
}

function Page({ below = true, inHow = false }: { below?: boolean; inHow?: boolean }) {
  const heading = (
    <h2 data-split-heading="" data-below={below ? "" : undefined} data-testid="heading">
      {TITLE}
    </h2>
  );
  return (
    <main>
      {inHow ? (
        <section data-how-section="">
          <div data-how-pin="">{heading}</div>
        </section>
      ) : (
        <section>{heading}</section>
      )}
    </main>
  );
}

function mount(props: { below?: boolean; inHow?: boolean } = {}, lang = "en") {
  document.documentElement.lang = lang;
  const view = render(
    <>
      <Page {...props} />
      <SectionReveals />
    </>,
  );
  return { ...view, heading: view.getByTestId("heading") };
}

const onlyLeaves = (heading: HTMLElement) =>
  Array.from(heading.querySelectorAll<HTMLElement>(".inline-block")).filter((el) => !el.querySelector(".inline-block"));

/** The ScrollTrigger.create options that watch this heading. */
function headingTrigger(spy: MockInstance<typeof ScrollTrigger.create>, heading: Element) {
  return spy.mock.calls.map((call) => call[0]).find((vars) => vars.trigger === heading);
}

let createSpy: MockInstance<typeof ScrollTrigger.create>;
let splitSpy: MockInstance<typeof SplitText.create>;

beforeEach(() => {
  installMotionStubs();
  setReducedMotion(false);
  mockLayout();
  createSpy = vi.spyOn(ScrollTrigger, "create");
  splitSpy = vi.spyOn(SplitText, "create");
});

afterEach(() => {
  cleanup();
  ScrollTrigger.getAll().forEach((trigger) => trigger.kill());
  vi.restoreAllMocks();
  document.documentElement.lang = "";
});

describe("heading split rules", () => {
  it("splits a heading below the viewport into words and characters for English and Chinese", () => {
    for (const lang of ["en", "zh"]) {
      const { heading, unmount } = mount({}, lang);

      expect(splitSpy).toHaveBeenCalledTimes(1);
      const [target, vars] = splitSpy.mock.calls[0]!;
      expect(target).toBe(heading);
      expect(vars).toMatchObject({
        type: "words,chars",
        aria: "auto",
        tag: "span",
        wordsClass: "inline-block",
        charsClass: "inline-block",
      });
      unmount();
      splitSpy.mockClear();
    }
  });

  it("splits Vietnamese by words only, never characters", () => {
    const { heading } = mount({}, "vi");

    expect(splitSpy).toHaveBeenCalledTimes(1);
    expect(splitSpy.mock.calls[0]![1]).toMatchObject({ type: "words", aria: "auto", tag: "span" });
    expect(onlyLeaves(heading).map((word) => word.textContent)).toEqual(["What", "you", "get"]);
  });

  it("hides the pieces at once with a 40px drop and an alternating 6 degree tilt, and watches the heading once at top 88%", () => {
    const { heading } = mount({}, "en");
    const pieces = onlyLeaves(heading);

    expect(pieces.length).toBe(Array.from(TITLE.replace(/\s/g, "")).length);
    pieces.forEach((piece, index) => {
      expect(Number(gsap.getProperty(piece, "opacity"))).toBe(0);
      expect(Number(gsap.getProperty(piece, "y"))).toBe(40);
      expect(Number(gsap.getProperty(piece, "rotation"))).toBe(index % 2 ? 6 : -6);
    });
    const watching = createSpy.mock.calls.filter((call) => call[0].trigger === heading);
    expect(watching).toHaveLength(1);
    expect(watching[0]![0]).toMatchObject({ start: "top 88%", once: true });
  });

  it("never splits or hides a heading that is already on screen or past", () => {
    const { heading } = mount({ below: false }, "en");

    expect(splitSpy).not.toHaveBeenCalled();
    expect(headingTrigger(createSpy, heading)).toBeUndefined();
    expect(heading.getAttribute("style")).toBeNull();
    expect(heading.children).toHaveLength(0);
    expect(heading.textContent).toBe(TITLE);
  });

  it("never splits the How it works heading inside the pinned scene", () => {
    const { heading } = mount({ inHow: true }, "en");

    expect(splitSpy).not.toHaveBeenCalled();
    expect(heading.children).toHaveLength(0);
    expect(heading.getAttribute("style")).toBeNull();
  });

  it("splits nothing under reduced motion", () => {
    setReducedMotion(true);
    const { heading } = mount({}, "en");

    expect(splitSpy).not.toHaveBeenCalled();
    expect(heading.children).toHaveLength(0);
    expect(heading.textContent).toBe(TITLE);
  });
});

describe("heading reveal", () => {
  it("springs the characters in once with elastic.out and a 0.03 stagger, then reverts to the plain text", () => {
    const { heading } = mount({}, "en");
    const vars = headingTrigger(createSpy, heading)!;
    const pieces = onlyLeaves(heading);

    act(() => vars.onEnter!({} as ScrollTrigger));
    const tweens = gsap.getTweensOf(pieces[0]!).filter((tween) => tween.vars.opacity === 1);
    expect(tweens).toHaveLength(1);
    expect(tweens[0]!.vars).toMatchObject({
      opacity: 1,
      y: 0,
      rotation: 0,
      duration: 1.15,
      ease: "elastic.out(1, 0.45)",
      stagger: 0.03,
      clearProps: "transform,opacity",
    });
    expect(heading.querySelector(".inline-block")).not.toBeNull();

    act(() => {
      tweens[0]!.progress(1);
    });
    expect(heading.textContent).toBe(TITLE);
    expect(heading.children).toHaveLength(0);
    expect(heading.hasAttribute("aria-label")).toBe(false);
    expect(heading.getAttribute("style") ?? "").toBe("");
  });

  it("springs Vietnamese words in with back.out(2.2) and a 0.08 stagger", () => {
    const { heading } = mount({}, "vi");
    const vars = headingTrigger(createSpy, heading)!;
    const words = onlyLeaves(heading);

    act(() => vars.onEnter!({} as ScrollTrigger));
    const tweens = gsap.getTweensOf(words[0]!).filter((tween) => tween.vars.opacity === 1);
    expect(tweens).toHaveLength(1);
    expect(tweens[0]!.vars).toMatchObject({ ease: "back.out(2.2)", stagger: 0.08, duration: 1.15 });
  });

  it("keeps the heading readable for assistive technology while split and plain afterwards", () => {
    const { heading } = mount({}, "en");

    expect(heading.getAttribute("aria-label")).toBe(TITLE);
    for (const piece of onlyLeaves(heading)) expect(piece.getAttribute("aria-hidden")).toBe("true");
  });

  it("reverts a split that has not finished when the module unmounts", () => {
    const { heading, unmount } = mount({}, "en");
    expect(heading.children.length).toBeGreaterThan(0);

    unmount();

    expect(heading.textContent).toBe(TITLE);
    expect(heading.querySelector("span")).toBeNull();
    expect(heading.hasAttribute("aria-label")).toBe(false);
  });

  it("reverts a split when reduced motion is turned on live", async () => {
    const { heading } = mount({}, "en");
    expect(heading.children.length).toBeGreaterThan(0);

    // gsap.matchMedia ignores two changes less than 2ms apart.
    await new Promise((resolve) => setTimeout(resolve, 10));
    act(() => setReducedMotion(true));

    expect(heading.textContent).toBe(TITLE);
    expect(heading.querySelector("span")).toBeNull();
  });

  it("splits the heading again when the window changes but it is still below the viewport", async () => {
    const { heading } = mount({}, "en");
    await new Promise((resolve) => setTimeout(resolve, 10));
    act(() => setViewport({ width: 800, height: 768 }));

    expect(heading.children.length).toBeGreaterThan(0);
  });
});

describe("single SplitText importer (D-37 M5)", () => {
  it("is imported only by features/landing/SectionReveals.tsx anywhere under src", () => {
    const src = join(process.cwd(), "src");
    const walk = (dir: string): string[] =>
      readdirSync(dir).flatMap((name) => {
        const path = join(dir, name);
        if (statSync(path).isDirectory()) return walk(path);
        return /\.(ts|tsx|js|jsx|mjs)$/.test(name) ? [path] : [];
      });
    const importers = walk(src)
      .filter((path) => readFileSync(path, "utf8").includes("gsap/SplitText"))
      .map((path) => relative(src, path).split(sep).join("/"));

    expect(importers).toEqual(["features/landing/SectionReveals.tsx"]);
  });
});

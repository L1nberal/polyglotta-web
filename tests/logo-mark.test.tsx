// @vitest-environment jsdom
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { LOGO_GEOMETRY, LogoMark, type LogoMarkSize } from "@/features/illustration/LogoMark";

/**
 * The P-bubble brand mark (D-36, UI-SPEC G-06-3.3): a primary tile, the white
 * letter P whose stem foot is a bubble tail, a counter hole in the tile colour
 * and a sun "voice" dot. Decorative only (threat T-06-79): the brand link's
 * accessible name stays the adjacent text "Polyglot".
 */
function parse(markup: string): SVGSVGElement {
  const host = document.createElement("div");
  host.innerHTML = markup;
  const svg = host.querySelector("svg");
  if (!svg) throw new Error(`no svg in ${markup.slice(0, 60)}`);
  return svg as SVGSVGElement;
}

function classesOf(el: Element | null | undefined): string[] {
  return (el?.getAttribute("class") ?? "").split(/\s+/).filter(Boolean);
}

describe("LogoMark", () => {
  it("renders a decorative 28px svg in the 32 x 32 box by default", () => {
    const markup = renderToStaticMarkup(<LogoMark />);
    const svg = parse(markup);
    expect(svg.getAttribute("aria-hidden")).toBe("true");
    expect(svg.getAttribute("focusable")).toBe("false");
    expect(svg.hasAttribute("data-logo-mark")).toBe(true);
    expect(classesOf(svg)).toContain("pointer-events-none");
    expect(svg.getAttribute("width")).toBe("28");
    expect(svg.getAttribute("height")).toBe("28");
    expect(svg.getAttribute("viewBox")).toBe("0 0 32 32");
    expect(svg.hasAttribute("role")).toBe(false);
    expect(markup).not.toContain("<title");
    expect(markup).not.toMatch(/<text\b/);
    expect(svg.textContent?.trim()).toBe("");
  });

  for (const size of [20, 24, 28, 32, 48, 64] as LogoMarkSize[]) {
    it(`draws four shapes (tile, letter, counter, dot) at ${size}px`, () => {
      const svg = parse(renderToStaticMarkup(<LogoMark size={size} />));
      expect(svg.getAttribute("width")).toBe(String(size));
      expect(svg.getAttribute("height")).toBe(String(size));
      expect(svg.querySelectorAll("rect")).toHaveLength(1);
      expect(svg.querySelectorAll("path")).toHaveLength(1);
      expect(svg.querySelectorAll("circle")).toHaveLength(2);
      expect(svg.children).toHaveLength(4);
    });
  }

  it("drops the voice dot below 20px (three shapes at 16px)", () => {
    const svg = parse(renderToStaticMarkup(<LogoMark size={16} />));
    expect(svg.getAttribute("width")).toBe("16");
    expect(svg.querySelectorAll("rect")).toHaveLength(1);
    expect(svg.querySelectorAll("path")).toHaveLength(1);
    expect(svg.querySelectorAll("circle")).toHaveLength(1);
    expect(svg.querySelector(".fill-sun")).toBeNull();
  });

  it("uses the G-06-3.3 geometry and token colours with no stroke", () => {
    const markup = renderToStaticMarkup(<LogoMark />);
    const svg = parse(markup);
    const rect = svg.querySelector("rect");
    expect(rect?.getAttribute("width")).toBe("32");
    expect(rect?.getAttribute("height")).toBe("32");
    expect(rect?.getAttribute("rx")).toBe("8");
    expect(classesOf(rect)).toContain("fill-primary");

    const letter = svg.querySelector("path");
    expect(LOGO_GEOMETRY.letter).toBe("M8 6.75H17.5A6.5 6.5 0 0 1 17.5 19.75H13.5V25.25L8 21.25Z");
    expect(letter?.getAttribute("d")).toBe(LOGO_GEOMETRY.letter);
    expect(classesOf(letter)).toContain("fill-primary-foreground");

    const [counter, dot] = Array.from(svg.querySelectorAll("circle"));
    expect(counter?.getAttribute("cx")).toBe("17.5");
    expect(counter?.getAttribute("cy")).toBe("13.25");
    expect(counter?.getAttribute("r")).toBe("2.5");
    expect(classesOf(counter), "the counter is a hole in the tile colour").toContain("fill-primary");

    expect(dot?.getAttribute("cx")).toBe("25.5");
    expect(dot?.getAttribute("cy")).toBe("7");
    expect(dot?.getAttribute("r")).toBe("2.25");
    expect(classesOf(dot)).toContain("fill-sun");

    expect(markup).not.toMatch(/\bstroke/);
    expect(markup).not.toMatch(/gradient/i);
    expect(LOGO_GEOMETRY.viewBox).toBe("0 0 32 32");
    expect(LOGO_GEOMETRY.tileRadius).toBe(8);
    expect(LOGO_GEOMETRY.counter).toEqual({ cx: 17.5, cy: 13.25, r: 2.5 });
    expect(LOGO_GEOMETRY.dot).toEqual({ cx: 25.5, cy: 7, r: 2.25 });
  });

  it("swaps tile and letter colours when inverse; the counter follows the tile and the dot stays sun", () => {
    const svg = parse(renderToStaticMarkup(<LogoMark inverse />));
    expect(classesOf(svg.querySelector("rect"))).toContain("fill-primary-foreground");
    expect(classesOf(svg.querySelector("path"))).toContain("fill-primary");
    expect(classesOf(svg.querySelector("path"))).not.toContain("fill-primary-foreground");
    const [counter, dot] = Array.from(svg.querySelectorAll("circle"));
    expect(classesOf(counter)).toContain("fill-primary-foreground");
    expect(classesOf(dot)).toContain("fill-sun");
  });

  it("passes a className through to the root", () => {
    const svg = parse(renderToStaticMarkup(<LogoMark className="ml-1" />));
    expect(classesOf(svg)).toEqual(expect.arrayContaining(["pointer-events-none", "shrink-0", "ml-1"]));
  });
});

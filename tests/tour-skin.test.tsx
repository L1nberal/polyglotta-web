// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { loadCatalog } from "./helpers";
import { installMotionStubs, setReducedMotion } from "./helpers-motion";

installMotionStubs();
const { default: FirstEntryTour } = await import("@/features/tour/FirstEntryTour");
const { gsap } = await import("gsap");

const messages = loadCatalog("en");

function renderTour() {
  return render(
    <NextIntlClientProvider locale="en" messages={messages} timeZone="UTC">
      <FirstEntryTour mode="replay" onClose={vi.fn()} />
    </NextIntlClientProvider>,
  );
}

/** Let Radix focus scope, popper and presence effects settle. */
async function settle() {
  await act(async () => {
    await new Promise((resolve) => setTimeout(resolve, 0));
  });
}

function nextButton() {
  return screen.getByRole("button", { name: /^(Next|Done)$/ });
}

async function goToStep(step: number) {
  for (let index = 1; index < step; index += 1) {
    fireEvent.click(nextButton());
    await settle();
  }
}

const cutoutNode = () => document.body.querySelector<HTMLElement>("[data-tour-cutout]");
const dialogNode = () => document.body.querySelector<HTMLElement>('[data-slot="popover-content"]');
const mascotNode = () => dialogNode()!.querySelectorAll<SVGElement>("svg[data-mascot-mood]");
const dotNodes = () => dialogNode()!.querySelectorAll<HTMLElement>("[data-tour-dot]");

beforeEach(() => {
  vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response("{}", { status: 200 })));
  document.body.innerHTML = `
    <main>
      <h1 tabindex="-1">Analyze</h1>
      <div data-tour="input"></div>
    </main>`;
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  setReducedMotion(false);
});

describe("tour spotlight skin (D-20, D-21)", () => {
  it("the cut-out is rounded-xl with a white ring, a sun ring and the cool 55% dim", async () => {
    renderTour();
    await settle();

    const cutout = cutoutNode()!;
    expect(cutout.hasAttribute("data-tour-cutout")).toBe(true);
    expect(cutout.className).toContain("rounded-xl");
    expect(cutout.className).not.toContain("rounded-2xl");
    expect(cutout.className).not.toContain("rounded-lg");

    const style = cutout.getAttribute("style") ?? "";
    expect(style).toContain("var(--card)");
    expect(style).toContain("var(--sun)");
    expect(style).toContain("calc(var(--tour-ring, 0px) * 2)");
    expect(style).toContain("100vmax rgb(30 33 71 / 0.55)");
    expect(style).not.toContain("rgb(42 31 23");
  });

  it("under reduced motion the cut-out jumps with no tween", async () => {
    setReducedMotion(true);
    const target = document.querySelector<HTMLElement>('[data-tour="input"]')!;
    Object.defineProperty(target, "getClientRects", { configurable: true, value: () => [{}] });
    target.getBoundingClientRect = () =>
      ({
        left: 100,
        top: 200,
        width: 120,
        height: 40,
        x: 100,
        y: 200,
        right: 220,
        bottom: 240,
        toJSON: () => ({}),
      }) as DOMRect;
    const to = vi.spyOn(gsap, "to");

    renderTour();
    await settle();
    await goToStep(2);

    const cutout = cutoutNode()!;
    expect(to).not.toHaveBeenCalledWith(cutout, expect.anything());
    expect(cutout.style.width).not.toBe("");
  });
});

describe("tour bubble skin (D-16, D-21)", () => {
  const currentDots = () => Array.from(dotNodes()).filter((dot) => dot.className.includes("bg-primary"));

  it("is a white rounded-xl popover with a Baloo 2 title", async () => {
    renderTour();
    await settle();

    const dialog = dialogNode()!;
    expect(dialog.className).toContain("rounded-xl");
    expect(dialog.className).not.toContain("rounded-2xl");
    expect(dialog.className).toContain("p-4");
    expect(screen.getByRole("heading", { level: 2 }).className).toContain("font-heading");
  });

  it("shows one aria-hidden mascot and five aria-hidden dots, one indigo and wide, moving on Next", async () => {
    renderTour();
    await settle();

    expect(mascotNode()).toHaveLength(1);
    expect(mascotNode()[0]!.getAttribute("aria-hidden")).toBe("true");
    expect(mascotNode()[0]!.getAttribute("class")).toContain("size-12");
    expect(dotNodes()).toHaveLength(5);
    for (const dot of Array.from(dotNodes())) expect(dot.getAttribute("aria-hidden")).toBe("true");

    expect(currentDots()).toHaveLength(1);
    expect(currentDots()[0]).toBe(dotNodes()[0]);
    expect(currentDots()[0]!.className).toContain("w-6");
    // The current dot is a bar (rounded-sm); the inactive dots stay true circles.
    expect(currentDots()[0]!.className).toContain("rounded-sm");
    expect(currentDots()[0]!.className).not.toContain("rounded-full");
    for (const dot of Array.from(dotNodes()).slice(1)) expect(dot.className).toContain("rounded-full");

    fireEvent.click(nextButton());
    await settle();

    expect(currentDots()).toHaveLength(1);
    expect(currentDots()[0]).toBe(dotNodes()[1]);
  });

  it("uses the hello mood, and cheer on the last step", async () => {
    renderTour();
    await settle();
    expect(mascotNode()[0]!.getAttribute("data-mascot-mood")).toBe("hello");

    await goToStep(4);
    expect(mascotNode()[0]!.getAttribute("data-mascot-mood")).toBe("hello");

    await goToStep(2);
    expect(screen.getByText("Step 5 of 5")).toBeTruthy();
    expect(mascotNode()[0]!.getAttribute("data-mascot-mood")).toBe("cheer");
  });

  it("keeps focus on Next and announces each step", async () => {
    renderTour();
    await settle();

    expect(document.activeElement).toBe(nextButton());
    const region = document.querySelector('[aria-live="polite"]')!;
    expect(region.textContent).toBe("Step 1 of 5: Start with some text");

    fireEvent.click(nextButton());
    await settle();

    expect(document.activeElement).toBe(nextButton());
    expect(region.textContent).toBe("Step 2 of 5: Scan it");
  });

  it("animates only under motion-safe: every animation class carries the prefix", async () => {
    setReducedMotion(true);
    renderTour();
    await settle();

    const classes = dialogNode()!.className.split(/\s+/);
    expect(classes).toContain("motion-safe:animate-in");
    expect(classes).toContain("motion-reduce:animate-none");
    expect(classes).not.toContain("animate-in");
    expect(classes).not.toContain("data-open:animate-in");
    const mascotClass = mascotNode()[0]!.getAttribute("class") ?? "";
    expect(mascotClass).toContain("motion-safe:animate-mascot-wiggle");
    expect(mascotClass.split(/\s+/)).not.toContain("animate-mascot-wiggle");
  });
});

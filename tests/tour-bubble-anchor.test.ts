import { describe, expect, it } from "vitest";
import { bubbleAnchor } from "@/features/tour/FirstEntryTour";

/**
 * The tour bubble opens downward from its anchor point with a 16px gap, and must
 * stay 16px clear of the top and bottom edges for every step.
 */
const VIEWPORT = { width: 1200, height: 800 };
const GAP = 16;
const bubbleTop = (anchorY: number) => anchorY + GAP;

function staysOnScreen(anchorY: number, height: number) {
  expect(bubbleTop(anchorY)).toBeGreaterThanOrEqual(16);
  expect(bubbleTop(anchorY) + height).toBeLessThanOrEqual(VIEWPORT.height - 16);
}

describe("bubbleAnchor", () => {
  it("opens below a target when the bubble fits there, centred on it", () => {
    const anchor = bubbleAnchor(VIEWPORT, { top: 100, bottom: 200, left: 300, width: 200 }, 250);

    expect(anchor).toEqual({ x: 400, y: 200 });
    staysOnScreen(anchor.y, 250);
  });

  it("opens above a target near the bottom edge", () => {
    const anchor = bubbleAnchor(VIEWPORT, { top: 600, bottom: 760, left: 0, width: 100 }, 250);

    expect(bubbleTop(anchor.y) + 250).toBe(600 - GAP);
    staysOnScreen(anchor.y, 250);
  });

  it("overlaps a target taller than the room on either side instead of leaving the screen (step 1)", () => {
    const anchor = bubbleAnchor(VIEWPORT, { top: 120, bottom: 790, left: 100, width: 1000 }, 300);

    expect(bubbleTop(anchor.y)).toBe(120 + GAP);
    staysOnScreen(anchor.y, 300);
  });

  it("keeps a bubble for a target that is partly off the top edge on screen", () => {
    const anchor = bubbleAnchor(VIEWPORT, { top: -400, bottom: 780, left: 100, width: 1000 }, 300);

    staysOnScreen(anchor.y, 300);
  });

  it("opens a centered step from the screen centre when it fits", () => {
    const anchor = bubbleAnchor(VIEWPORT, null, 300);

    expect(bubbleTop(anchor.y)).toBe(400);
    staysOnScreen(anchor.y, 300);
  });

  it("pushes a tall centered step up only as far as the bottom edge needs (steps 3 and 4)", () => {
    const anchor = bubbleAnchor(VIEWPORT, null, 600);

    expect(bubbleTop(anchor.y) + 600).toBe(VIEWPORT.height - 16);
    staysOnScreen(anchor.y, 600);
  });
});

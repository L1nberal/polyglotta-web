import { describe, expect, it } from "vitest";
import {
  AUTO_START_DELAY_MS,
  SPOTLIGHT_PADDING,
  TOUR_STEPS,
  initialTourState,
  resolveTarget,
  shouldAutoStart,
  tourReducer,
} from "@/features/tour/tour-machine";

/** A document stand-in: querySelectorAll answers per `data-tour` value, no layout needed. */
function fakeDoc(byTarget: Record<string, unknown[]>) {
  return {
    querySelectorAll: (selector: string) => {
      const match = /\[data-tour="([^"]+)"\]/.exec(selector);
      return (match ? (byTarget[match[1]!] ?? []) : []) as unknown as NodeListOf<HTMLElement>;
    },
  };
}

describe("tour machine (D-16, D-17)", () => {
  it("waits 600 ms before auto-starting", () => {
    expect(AUTO_START_DELAY_MS).toBe(600);
  });

  it("has the five steps in order", () => {
    expect(TOUR_STEPS.map((step) => step.id)).toEqual([
      "input",
      "scan",
      "words",
      "save",
      "collections",
    ]);
  });

  it("clamps back at the first step and next advances", () => {
    expect(tourReducer(initialTourState, "back")).toEqual({ index: 0, open: true });
    expect(tourReducer(initialTourState, "next")).toEqual({ index: 1, open: true });
    expect(tourReducer({ index: 3, open: true }, "back")).toEqual({ index: 2, open: true });
  });

  it("closes when next is pressed on the last step, and on close", () => {
    expect(tourReducer({ index: 4, open: true }, "next")).toEqual({ index: 4, open: false });
    expect(tourReducer({ index: 2, open: true }, "close")).toEqual({ index: 2, open: false });
  });

  it("auto-starts only for (null, input on screen, not busy, not typed)", () => {
    const ok = { tourCompletedAt: null, hasInput: true, busy: false, typed: false };

    expect(shouldAutoStart(ok)).toBe(true);
    expect(shouldAutoStart({ ...ok, tourCompletedAt: undefined })).toBe(false);
    expect(shouldAutoStart({ ...ok, tourCompletedAt: "2026-11-30T10:00:00.000Z" })).toBe(false);
    expect(shouldAutoStart({ ...ok, hasInput: false })).toBe(false);
    expect(shouldAutoStart({ ...ok, busy: true })).toBe(false);
    expect(shouldAutoStart({ ...ok, typed: true })).toBe(false);
  });

  it("pads the cut-out by 8px", () => {
    expect(SPOTLIGHT_PADDING).toBe(8);
  });
});

describe("resolveTarget (D-16, UI-SPEC partial: targets missing)", () => {
  const scan = { name: "scan" } as unknown as HTMLElement;
  const second = { name: "second" } as unknown as HTMLElement;

  it("returns the element when it is present and visible", () => {
    const result = resolveTarget("scan", fakeDoc({ scan: [scan] }), () => true);
    expect(result).toEqual({ kind: "element", el: scan });
  });

  it("is centered when the target is absent", () => {
    expect(resolveTarget("words", fakeDoc({ scan: [scan] }), () => true)).toEqual({ kind: "centered" });
  });

  it("is centered when the only candidate is not visible", () => {
    expect(resolveTarget("scan", fakeDoc({ scan: [scan] }), () => false)).toEqual({ kind: "centered" });
  });

  it("takes the first visible of two candidates", () => {
    const result = resolveTarget("scan", fakeDoc({ scan: [scan, second] }), (el) => el === second);
    expect(result).toEqual({ kind: "element", el: second });
  });

  it("is centered for a Words panel that is hidden, and finds a visible Collections link", () => {
    const words = { name: "words" } as unknown as HTMLElement;
    const link = { name: "collections" } as unknown as HTMLElement;
    const doc = fakeDoc({ words: [words], collections: [link] });

    expect(resolveTarget("words", doc, (el) => el !== words)).toEqual({ kind: "centered" });
    expect(resolveTarget("collections", doc, () => true)).toEqual({ kind: "element", el: link });
  });
});

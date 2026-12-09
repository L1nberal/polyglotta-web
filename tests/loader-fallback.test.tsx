// @vitest-environment jsdom
import { act, cleanup, render } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { installMotionStubs } from "./helpers-motion";

/**
 * D-25, review WR-02: a motion or tour chunk that fails to load (offline, flaky network, a
 * content blocker) must leave the page exactly as the server rendered it. Each lazy root is
 * mocked so its dynamic import rejects; the loaders must render nothing, throw nothing and
 * never record the tour as seen.
 */

vi.mock("@/features/landing/HeroWordsMotion", () => {
  throw new Error("chunk blocked");
});
vi.mock("@/features/landing/HeroDemoMotion", () => {
  throw new Error("chunk blocked");
});
vi.mock("@/features/landing/SectionReveals", () => {
  throw new Error("chunk blocked");
});
vi.mock("@/features/landing/MascotMotion", () => {
  throw new Error("chunk blocked");
});
vi.mock("@/features/landing/MarqueeMotion", () => {
  throw new Error("chunk blocked");
});
vi.mock("@/features/landing/HeroRideMotion", () => {
  throw new Error("chunk blocked");
});
vi.mock("@/features/tour/FirstEntryTour", () => {
  throw new Error("chunk blocked");
});

/*
 * In the app router, next/dynamic is React.lazy under Suspense: a rejected import is rethrown
 * during render and, with no error boundary, takes the whole page down. Vitest resolves the
 * pages-router flavour of next/dynamic, which swallows the rejection into its loading state,
 * so this mirrors the production behaviour and lets the .catch fallback be proven.
 */
vi.mock("next/dynamic", async () => {
  const React = await import("react");
  return {
    default: (loader: () => Promise<{ default: React.ComponentType<object> }>) => {
      const Lazy = React.lazy(loader);
      return function DynamicStub() {
        return React.createElement(React.Suspense, { fallback: null }, React.createElement(Lazy));
      };
    },
  };
});

const search = new URLSearchParams("");
vi.mock("next/navigation", () => ({
  useSearchParams: () => search,
  usePathname: () => "/en/analyze",
  useRouter: () => ({ replace: vi.fn() }),
}));

installMotionStubs();
const { LandingMotion } = await import("@/features/landing/LandingMotion");
const { TourLoader, resetTourLoaderForTests } = await import("@/features/tour/TourLoader");

/** Let the rejected dynamic imports settle and React re-render. */
async function settle() {
  await act(async () => {
    await new Promise((resolve) => setTimeout(resolve, 0));
    await new Promise((resolve) => setTimeout(resolve, 0));
  });
}

let fetchSpy: ReturnType<typeof vi.fn>;
let consoleError: ReturnType<typeof vi.spyOn>;
let unhandled: unknown[];
const onUnhandled = (reason: unknown) => unhandled.push(reason);
let windowErrors: string[];
const onWindowError = (event: ErrorEvent) => {
  windowErrors.push(event.message);
  event.preventDefault();
};

beforeEach(() => {
  installMotionStubs();
  resetTourLoaderForTests();
  fetchSpy = vi.fn();
  vi.stubGlobal("fetch", fetchSpy);
  consoleError = vi.spyOn(console, "error").mockImplementation(() => {});
  unhandled = [];
  windowErrors = [];
  process.on("unhandledRejection", onUnhandled);
  window.addEventListener("error", onWindowError);
});

afterEach(() => {
  process.off("unhandledRejection", onUnhandled);
  window.removeEventListener("error", onWindowError);
  cleanup();
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  document.body.innerHTML = "";
});

describe("loader fallbacks (D-25, WR-02)", () => {
  it("LandingMotion renders nothing and logs no error when every motion chunk fails", async () => {
    const { container } = render(<LandingMotion />);
    await settle();

    expect(container.childElementCount).toBe(0);
    expect(container.innerHTML).toBe("");
    expect(consoleError).not.toHaveBeenCalled();
    expect(unhandled).toEqual([]);
    expect(windowErrors).toEqual([]);
  });

  it("TourLoader renders no tour and calls no tour api when the tour chunk fails", async () => {
    vi.useFakeTimers();
    document.body.innerHTML = `<main><div data-tour="input"><textarea></textarea></div></main>`;

    const { container } = render(<TourLoader autoStart />);
    await act(async () => {
      vi.advanceTimersByTime(600);
    });
    vi.useRealTimers();
    await settle();

    expect(container.innerHTML).toBe("");
    expect(document.querySelector('[role="dialog"]')).toBeNull();
    expect(fetchSpy).not.toHaveBeenCalled();
    expect(consoleError).not.toHaveBeenCalled();
    expect(unhandled).toEqual([]);
    expect(windowErrors).toEqual([]);
  });
});

// @vitest-environment jsdom
import { act, cleanup, fireEvent, render } from "@testing-library/react";
import { gsap } from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { FeatureGrid } from "@/features/landing/FeatureGrid";
import { HeroDemo } from "@/features/landing/HeroDemo";
import { HowItWorks } from "@/features/landing/HowItWorks";
import {
  BEATS,
  DEMO_HOLD_START,
  DEMO_REPEAT_DELAY,
  REVEAL_START,
  shouldPlay,
} from "@/features/landing/demo-motion";
import {
  DEMO_BEAT_EVENT,
  HERO_ENTRANCE_EVENT,
  HERO_ENTRANCE_FALLBACK_MS,
} from "@/features/landing/hero-words";
import { flatten, loadCatalog } from "./helpers";
import { installMotionStubs, setReducedMotion } from "./helpers-motion";

// gsap.registerPlugin(ScrollTrigger) reads window.matchMedia while the motion module
// is evaluated, so the stubs must exist before it is imported (Pitfall 9).
installMotionStubs();
const { default: HeroDemoMotion } = await import("@/features/landing/HeroDemoMotion");
const { default: SectionReveals } = await import("@/features/landing/SectionReveals");

const messages = flatten(loadCatalog("en"));

const labels = {
  alt: messages["landing.demo.alt"],
  passageLabel: messages["landing.demo.passageLabel"],
  saved: messages["landing.demo.saved"],
  pause: messages["landing.demo.pause"],
  play: messages["landing.demo.play"],
};

/**
 * The hero demo page. By default the headline entrance has already finished
 * (data-entrance="done"), so the play, pause and toggle tests keep their meaning;
 * `entered={false}` renders a headline whose entrance has not signalled yet.
 */
function Page({ entered = true }: { entered?: boolean }) {
  return (
    <>
      <h1 data-testid="hero-title" {...(entered ? { "data-entrance": "done" } : {})}>
        {messages["landing.hero.title"]}
      </h1>
      <HeroDemo locale="en" labels={labels} />
      <HeroDemoMotion />
    </>
  );
}

function setHidden(hidden: boolean) {
  Object.defineProperty(document, "visibilityState", {
    configurable: true,
    get: () => (hidden ? "hidden" : "visible"),
  });
  document.dispatchEvent(new Event("visibilitychange"));
}

beforeEach(() => {
  installMotionStubs();
  setReducedMotion(false);
  setHidden(false);
});

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.useRealTimers();
});

describe("shouldPlay", () => {
  for (const manual of [false, true]) {
    for (const inView of [false, true]) {
      for (const hidden of [false, true]) {
        const expected = !manual && inView && !hidden;
        it(`manual=${manual} inView=${inView} hidden=${hidden} -> ${expected}`, () => {
          expect(shouldPlay({ manual, inView, hidden })).toBe(expected);
        });
      }
    }
  }
});

/** Renders the page and returns the demo timeline plus the captured ScrollTrigger config. */
function mountAnimated({ entered = true }: { entered?: boolean } = {}) {
  const timelineSpy = vi.spyOn(gsap, "timeline");
  const createSpy = vi.spyOn(ScrollTrigger, "create");
  const view = render(<Page entered={entered} />);
  const root = view.container.querySelector<HTMLElement>("[data-demo-root]")!;
  const toggle = root.querySelector<HTMLButtonElement>("[data-demo-toggle]")!;
  const tl = timelineSpy.mock.results[0]?.value as gsap.core.Timeline | undefined;
  const config = createSpy.mock.calls[0]?.[0] as { onToggle: (self: { isActive: boolean }) => void } | undefined;
  const setInView = (isActive: boolean) => act(() => config!.onToggle({ isActive }));
  return { ...view, root, toggle, tl, timelineSpy, createSpy, setInView };
}

describe("hero demo motion", () => {
  it("creates nothing under reduced motion and leaves the final frame and a hidden toggle", () => {
    setReducedMotion(true);
    const timelineSpy = vi.spyOn(gsap, "timeline");
    const { container } = render(<Page />);
    const root = container.querySelector<HTMLElement>("[data-demo-root]")!;
    const toggle = root.querySelector<HTMLButtonElement>("[data-demo-toggle]")!;

    expect(timelineSpy).not.toHaveBeenCalled();
    expect(root.dataset.demoState).toBeUndefined();
    expect(toggle.disabled).toBe(true);
    expect(toggle.className).toContain("motion-reduce:hidden");
  });

  it("builds one looping timeline and enables the toggle after hydration", () => {
    const { root, toggle, timelineSpy } = mountAnimated();

    expect(timelineSpy).toHaveBeenCalledTimes(1);
    expect(timelineSpy.mock.calls[0]![0]).toMatchObject({ repeat: -1, repeatDelay: DEMO_REPEAT_DELAY });
    expect(DEMO_REPEAT_DELAY).toBe(1.2);
    expect(root.dataset.demoState).toBe("ready");
    expect(toggle.disabled).toBe(false);
    expect(toggle.classList.contains("invisible")).toBe(false);
  });

  it("pauses when scrolled off-screen and plays again when it returns", () => {
    const { tl, setInView } = mountAnimated();

    setInView(true);
    expect(tl!.paused()).toBe(false);
    setInView(false);
    expect(tl!.paused()).toBe(true);
    setInView(true);
    expect(tl!.paused()).toBe(false);
  });

  it("pauses in a hidden tab and resumes when visible and not paused by the visitor", () => {
    const { tl, setInView } = mountAnimated();
    setInView(true);

    act(() => setHidden(true));
    expect(tl!.paused()).toBe(true);
    act(() => setHidden(false));
    expect(tl!.paused()).toBe(false);
  });

  it("lets the Pause / Play button win over scroll and visibility", () => {
    const { tl, toggle, setInView } = mountAnimated();
    setInView(true);

    fireEvent.click(toggle);
    expect(tl!.paused()).toBe(true);
    expect(toggle.getAttribute("aria-label")).toBe(messages["landing.demo.play"]);
    expect(toggle.dataset.state).toBe("paused");

    setInView(false);
    setInView(true);
    act(() => setHidden(true));
    act(() => setHidden(false));
    expect(tl!.paused()).toBe(true);

    fireEvent.click(toggle);
    expect(tl!.paused()).toBe(false);
    expect(toggle.getAttribute("aria-label")).toBe(messages["landing.demo.pause"]);
    expect(toggle.dataset.state).toBe("playing");
  });

  it("removes its listener and state on unmount", () => {
    const removeSpy = vi.spyOn(document, "removeEventListener");
    const { root, toggle, unmount } = mountAnimated();

    unmount();

    expect(removeSpy.mock.calls.some(([type]) => type === "visibilitychange")).toBe(true);
    expect(root.dataset.demoState).toBeUndefined();
    expect(toggle.disabled).toBe(true);
  });

  it("reverts to the static frame when reduced motion is turned on live, and back", async () => {
    const { root, toggle } = mountAnimated();
    expect(root.dataset.demoState).toBe("ready");

    act(() => setReducedMotion(true));
    expect(root.dataset.demoState).toBeUndefined();
    expect(toggle.disabled).toBe(true);

    // gsap.matchMedia ignores two changes less than 2ms apart.
    await new Promise((resolve) => setTimeout(resolve, 10));
    act(() => setReducedMotion(false));
    expect(root.dataset.demoState).toBe("ready");
    expect(toggle.disabled).toBe(false);
  });

  it("never touches the hero heading", () => {
    const { getByTestId } = render(<Page />);

    expect(getByTestId("hero-title").getAttribute("style")).toBeNull();
  });
});

/** Counts DEMO_BEAT_EVENT on window and keeps each detail. */
function countBeats() {
  const details: unknown[] = [];
  const listener = (event: Event) => details.push((event as CustomEvent).detail);
  window.addEventListener(DEMO_BEAT_EVENT, listener);
  return { details, stop: () => window.removeEventListener(DEMO_BEAT_EVENT, listener) };
}

describe("hero demo entrance gate (G-06-3 node budget)", () => {
  it("holds the finished frame, ready but paused, until the headline entrance signals", () => {
    const { root, tl, setInView } = mountAnimated({ entered: false });
    setInView(true);

    expect(root.dataset.demoState).toBe("ready");
    expect(tl!.paused()).toBe(true);
    expect(tl!.time()).toBeCloseTo(DEMO_HOLD_START, 5);
  });

  it("plays from the hold once the entrance event arrives", () => {
    const { tl, setInView } = mountAnimated({ entered: false });
    setInView(true);
    expect(tl!.paused()).toBe(true);

    act(() => {
      window.dispatchEvent(new Event(HERO_ENTRANCE_EVENT));
    });
    expect(tl!.paused()).toBe(false);
  });

  it("plays at once when the h1 is already marked done", () => {
    const { tl, setInView } = mountAnimated({ entered: true });
    setInView(true);
    expect(tl!.paused()).toBe(false);
  });

  it("starts on the fallback 3000ms after mount when no signal ever arrives", () => {
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
    const { tl, setInView } = mountAnimated({ entered: false });
    setInView(true);

    act(() => {
      vi.advanceTimersByTime(HERO_ENTRANCE_FALLBACK_MS - 1);
    });
    expect(tl!.paused()).toBe(true);
    act(() => {
      vi.advanceTimersByTime(1);
    });
    expect(tl!.paused()).toBe(false);
  });

  it("still lets the visitor's Pause win after the entrance", () => {
    const { tl, toggle, setInView } = mountAnimated({ entered: false });
    setInView(true);
    fireEvent.click(toggle);

    act(() => {
      window.dispatchEvent(new Event(HERO_ENTRANCE_EVENT));
    });
    expect(tl!.paused()).toBe(true);

    fireEvent.click(toggle);
    expect(tl!.paused()).toBe(false);
  });

  it("does not play off-screen after the entrance", () => {
    const { tl, setInView } = mountAnimated({ entered: false });
    setInView(false);
    act(() => {
      window.dispatchEvent(new Event(HERO_ENTRANCE_EVENT));
    });
    expect(tl!.paused()).toBe(true);
  });

  it("removes the entrance listener and the fallback timer on unmount", () => {
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
    const removeSpy = vi.spyOn(window, "removeEventListener");
    const { unmount } = mountAnimated({ entered: false });
    unmount();

    expect(removeSpy.mock.calls.some(([type]) => type === HERO_ENTRANCE_EVENT)).toBe(true);
    expect(vi.getTimerCount()).toBe(0);
  });
});

describe("hero demo saved beat (G-06-3 M3 trigger)", () => {
  it("dispatches exactly one saved beat when the timeline plays through BEATS.savedStart", () => {
    const { tl } = mountAnimated();
    const beats = countBeats();

    // Going backwards also fires callbacks, so the rewind is silent.
    tl!.seek(0, true);
    tl!.seek(BEATS.savedStart + 0.01, false);

    expect(beats.details).toEqual(["saved"]);
    beats.stop();
  });

  it("dispatches no beat on mount without a signal, with the signal given, or through the late seek", () => {
    const beats = countBeats();

    const waiting = mountAnimated({ entered: false });
    expect(beats.details).toHaveLength(0);
    act(() => {
      window.dispatchEvent(new Event(HERO_ENTRANCE_EVENT));
    });
    expect(beats.details).toHaveLength(0);
    waiting.unmount();
    vi.restoreAllMocks();

    // jsdom computes the mock as visible, so this mount takes the WR-02 late seek
    // from 0 straight to the hold, across BEATS.savedStart.
    const entered = mountAnimated({ entered: true });
    expect(getComputedStyle(entered.root.querySelector("[data-demo-mock]")!).visibility).toBe("visible");
    expect(entered.tl!.time()).toBeCloseTo(DEMO_HOLD_START, 5);
    expect(beats.details).toHaveLength(0);
    beats.stop();
  });
});

const steps = ["step1", "step2", "step3"].map((key) => ({
  title: messages[`landing.how.${key}.title`],
  body: messages[`landing.how.${key}.body`],
}));
const features = ["meanings", "youtube", "collections", "srs", "languages"].map((key) => ({
  title: messages[`landing.features.${key}.title`],
  body: messages[`landing.features.${key}.body`],
}));

describe("section reveals", () => {
  it("creates no ScrollTrigger batch under reduced motion", () => {
    setReducedMotion(true);
    const batchSpy = vi.spyOn(ScrollTrigger, "batch");
    render(<SectionReveals />);

    expect(batchSpy).not.toHaveBeenCalled();
  });

  it("creates one one-time batch over [data-reveal] without reduced motion", () => {
    const batchSpy = vi.spyOn(ScrollTrigger, "batch");
    render(
      <>
        <HowItWorks title="t" steps={steps} />
        <FeatureGrid title="f" features={features} />
        <SectionReveals />
      </>,
    );

    expect(batchSpy).toHaveBeenCalledTimes(1);
    const [selector, options] = batchSpy.mock.calls[0]!;
    expect(selector).toBe("[data-reveal]");
    expect(options).toMatchObject({ once: true, start: "top 85%" });
    expect(REVEAL_START).toBe("top 85%");
    expect(options).not.toHaveProperty("scrub");
    expect(options).not.toHaveProperty("pin");
  });

  it("marks 3 steps and 5 feature cards for reveal without hiding them in CSS", () => {
    const how = renderToStaticMarkup(<HowItWorks title="t" steps={steps} />);
    const grid = renderToStaticMarkup(<FeatureGrid title="f" features={features} />);

    expect(how.match(/data-reveal/g)).toHaveLength(3);
    expect(grid.match(/data-reveal/g)).toHaveLength(5);
    expect(how).not.toContain("opacity-0");
    expect(grid).not.toContain("opacity-0");
  });
});

// @vitest-environment jsdom
import { act, cleanup, render } from "@testing-library/react";
import { gsap } from "gsap";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { Mascot } from "@/features/illustration/Mascot";
import {
  MASCOT_HAPPY,
  MASCOT_PART_NAMES,
  findMascotParts,
  startMascot,
  type MascotTween,
  type MascotTweener,
  type MascotVars,
} from "@/features/illustration/mascot-motion";
import { Hero } from "@/features/landing/Hero";
import { DEMO_BEAT_EVENT, HERO_ENTRANCE_EVENT } from "@/features/landing/hero-words";
import { flatten, loadCatalog } from "./helpers";
import { installMotionStubs, setReducedMotion } from "./helpers-motion";

/**
 * M3 hero mascot life (D-37, UI-SPEC G-06-3.4): MascotMotion over the server hero, and the
 * GSAP-free recipe in illustration/mascot-motion.ts driven by a recording fake tweener.
 */

// The motion module registers useGSAP, which reads window.matchMedia: stubs first.
installMotionStubs();
const { default: MascotMotion } = await import("@/features/landing/MascotMotion");

const messages = flatten(loadCatalog("en"));
const MOUTH_PARTS = new Set(["mouth-smile", "mouth-open", "mouth-grin"]);
const OWN_EVENT_TYPES = new Set([
  "pointermove",
  "pointerenter",
  "pointerleave",
  "focus",
  "blur",
  "focusin",
  "focusout",
  "visibilitychange",
  HERO_ENTRANCE_EVENT,
  DEMO_BEAT_EVENT,
]);

/** IntersectionObserver fake that lets a test report the mascot in or out of view. */
class CapturingObserver {
  static instances: CapturingObserver[] = [];
  targets: Element[] = [];
  disconnected = false;
  constructor(private readonly callback: (entries: { target: Element; isIntersecting: boolean }[]) => void) {
    CapturingObserver.instances.push(this);
  }
  observe(target: Element) {
    this.targets.push(target);
  }
  unobserve() {}
  disconnect() {
    this.disconnected = true;
  }
  takeRecords() {
    return [];
  }
  report(isIntersecting: boolean) {
    this.callback(this.targets.map((target) => ({ target, isIntersecting })));
  }
}

/** Answer `(hover: hover) and (pointer: fine)` with true, like a laptop with a mouse. */
function allowFinePointer() {
  const stub = window.matchMedia;
  window.matchMedia = ((query: string) => {
    const list = stub(query);
    return /pointer:\s*fine/.test(query) ? { ...list, matches: true } : list;
  }) as typeof window.matchMedia;
}

function setHidden(hidden: boolean) {
  Object.defineProperty(document, "visibilityState", {
    configurable: true,
    get: () => (hidden ? "hidden" : "visible"),
  });
  document.dispatchEvent(new Event("visibilitychange"));
}

/**
 * The real server hero (en) with a demo-like aside that holds the Pause button. The button is
 * enabled (as HeroDemoMotion leaves it) unless `toggleDisabled`, its server state.
 */
function mountHero({ toggleDisabled = false }: { toggleDisabled?: boolean } = {}): HTMLElement {
  const host = document.createElement("div");
  host.innerHTML = renderToStaticMarkup(
    <Hero
      locale="en"
      title={messages["landing.hero.title"]!}
      tagline={messages["landing.tagline"]!}
      ctaLabel={messages["landing.cta"]!}
      loginLabel={messages["landing.login"]!}
      aside={
        <div data-demo-root="" className="relative z-10">
          <button
            type="button"
            data-demo-toggle=""
            data-state="playing"
            aria-label="Pause animation"
            disabled={toggleDisabled}
          />
          <p>demo passage</p>
        </div>
      }
    />,
  );
  document.body.appendChild(host);
  return host;
}

function part(host: Element, name: string): Element {
  return host.querySelector(`[data-hero-mascot] [data-mascot-part="${name}"]`)!;
}

type Call = { targets: Element[]; vars: MascotVars };

/** Spies on the gsap methods the recipe uses; every created tween is recorded with its targets. */
function spyGsap() {
  const calls: Call[] = [];
  const record = (targets: unknown, vars: unknown) => {
    const list = gsap.utils.toArray(targets as gsap.TweenTarget).filter((t): t is Element => t instanceof Element);
    calls.push({ targets: list, vars: (vars ?? {}) as MascotVars });
  };
  const to = gsap.to.bind(gsap);
  const set = gsap.set.bind(gsap);
  const fromTo = gsap.fromTo.bind(gsap);
  const quickTo = gsap.quickTo.bind(gsap);
  const delayedCall = gsap.delayedCall.bind(gsap);
  const quickValues: { target: Element; property: string; value: number }[] = [];
  const delayed: { delay: number; callback: () => void; tween: gsap.core.Tween }[] = [];
  const spies = {
    to: vi.spyOn(gsap, "to").mockImplementation(((targets: gsap.TweenTarget, vars: gsap.TweenVars) => {
      record(targets, vars);
      return to(targets, vars);
    }) as typeof gsap.to),
    set: vi.spyOn(gsap, "set").mockImplementation(((targets: gsap.TweenTarget, vars: gsap.TweenVars) => {
      record(targets, vars);
      return set(targets, vars);
    }) as typeof gsap.set),
    fromTo: vi.spyOn(gsap, "fromTo").mockImplementation(((
      targets: gsap.TweenTarget,
      from: gsap.TweenVars,
      vars: gsap.TweenVars,
    ) => {
      record(targets, { ...from, ...vars });
      return fromTo(targets, from, vars);
    }) as typeof gsap.fromTo),
    quickTo: vi.spyOn(gsap, "quickTo").mockImplementation(((
      target: gsap.TweenTarget,
      property: string,
      vars?: gsap.TweenVars,
    ) => {
      const fn = quickTo(target, property, vars);
      const element = gsap.utils.toArray(target)[0] as Element;
      const wrapped = ((value: number, ...rest: unknown[]) => {
        quickValues.push({ target: element, property, value });
        return (fn as (...args: unknown[]) => gsap.core.Tween)(value, ...rest);
      }) as gsap.QuickToFunc;
      wrapped.tween = fn.tween;
      return wrapped;
    }) as typeof gsap.quickTo),
    delayedCall: vi.spyOn(gsap, "delayedCall").mockImplementation(((
      delay: number,
      callback: () => void,
      params?: unknown[],
    ) => {
      const tween = delayedCall(delay, callback, params);
      delayed.push({ delay, callback, tween });
      return tween;
    }) as typeof gsap.delayedCall),
  };
  return { calls, quickValues, delayed, spies };
}

/** Every vars object of a call, including its keyframes. */
function frames(vars: MascotVars): MascotVars[] {
  const keyframes = Array.isArray(vars.keyframes) ? (vars.keyframes as MascotVars[]) : [];
  return [vars, ...keyframes];
}

function partName(el: Element): string | null {
  return el.getAttribute("data-mascot-part");
}

/** Calls that animate `property` to `value` on the named part (vars or any keyframe). */
function callsSetting(calls: Call[], name: string, property: string, value: unknown): Call[] {
  return calls.filter(
    (call) =>
      call.targets.some((t) => partName(t) === name) && frames(call.vars).some((f) => f[property] === value),
  );
}

/**
 * Listener bookkeeping on window, document and the hero's elements, filtered to this module's event
 * types. React's own delegated listeners on the render container are not ours and are left out.
 */
function spyListeners() {
  const added: { target: EventTarget; type: string; listener: unknown; options: unknown }[] = [];
  const removed: { target: EventTarget; type: string; listener: unknown }[] = [];
  const add = EventTarget.prototype.addEventListener;
  const remove = EventTarget.prototype.removeEventListener;
  const ours = (target: EventTarget, type: string) =>
    OWN_EVENT_TYPES.has(type) &&
    (target === window || target === document || (target instanceof Element && target.closest("section") !== null));
  vi.spyOn(EventTarget.prototype, "addEventListener").mockImplementation(function (
    this: EventTarget,
    type: string,
    listener: EventListenerOrEventListenerObject | null,
    options?: boolean | AddEventListenerOptions,
  ) {
    if (ours(this, type)) added.push({ target: this, type, listener, options });
    return add.call(this, type, listener, options);
  });
  vi.spyOn(EventTarget.prototype, "removeEventListener").mockImplementation(function (
    this: EventTarget,
    type: string,
    listener: EventListenerOrEventListenerObject | null,
    options?: boolean | EventListenerOptions,
  ) {
    if (ours(this, type)) removed.push({ target: this, type, listener });
    return remove.call(this, type, listener, options);
  });
  // The test window carries its own copies of the two methods, so it is spied on separately.
  const windowAdd = window.addEventListener.bind(window);
  const windowRemove = window.removeEventListener.bind(window);
  vi.spyOn(window, "addEventListener").mockImplementation(((
    type: string,
    listener: EventListenerOrEventListenerObject | null,
    options?: boolean | AddEventListenerOptions,
  ) => {
    if (OWN_EVENT_TYPES.has(type)) added.push({ target: window, type, listener, options });
    return windowAdd(type, listener as EventListenerOrEventListenerObject, options);
  }) as typeof window.addEventListener);
  vi.spyOn(window, "removeEventListener").mockImplementation(((
    type: string,
    listener: EventListenerOrEventListenerObject | null,
    options?: boolean | EventListenerOptions,
  ) => {
    if (OWN_EVENT_TYPES.has(type)) removed.push({ target: window, type, listener });
    return windowRemove(type, listener as EventListenerOrEventListenerObject, options);
  }) as typeof window.removeEventListener);
  return { added, removed };
}

function enter() {
  act(() => {
    window.dispatchEvent(new Event(HERO_ENTRANCE_EVENT));
  });
}

beforeEach(() => {
  installMotionStubs();
  setReducedMotion(false);
  setHidden(false);
  CapturingObserver.instances = [];
  (globalThis as { IntersectionObserver?: unknown }).IntersectionObserver = CapturingObserver;
});

afterEach(() => {
  cleanup();
  document.body.innerHTML = "";
  vi.restoreAllMocks();
  vi.useRealTimers();
});

describe("MascotMotion (M3)", () => {
  it("creates no tween and adds no window listener under reduced motion; the mascot keeps its server markup", () => {
    setReducedMotion(true);
    const host = mountHero();
    const before = host.querySelector("[data-hero-mascot]")!.innerHTML;
    const gsapSpy = spyGsap();
    const listeners = spyListeners();

    render(<MascotMotion />);
    enter();

    expect(gsapSpy.calls).toEqual([]);
    expect(gsapSpy.spies.quickTo).not.toHaveBeenCalled();
    expect(gsapSpy.spies.delayedCall).not.toHaveBeenCalled();
    expect(listeners.added.filter((entry) => entry.target === window)).toEqual([]);
    expect(host.querySelector("[data-hero-mascot]")!.innerHTML).toBe(before);
  });

  it("starts nothing before the entrance, then drives both pupils through quickTo within 3 units", () => {
    allowFinePointer();
    const host = mountHero();
    const gsapSpy = spyGsap();
    const listeners = spyListeners();

    render(<MascotMotion />);
    expect(gsapSpy.calls.filter((call) => call.targets.some((t) => t.closest("[data-hero-mascot]")))).toEqual([]);
    expect(gsapSpy.spies.quickTo).not.toHaveBeenCalled();

    enter();

    const quickTargets = gsapSpy.spies.quickTo.mock.calls.map(([target, property]) => [
      partName(gsap.utils.toArray(target)[0] as Element),
      property,
    ]);
    expect(quickTargets).toEqual(
      expect.arrayContaining([
        ["pupil-l", "x"],
        ["pupil-l", "y"],
        ["pupil-r", "x"],
        ["pupil-r", "y"],
      ]),
    );

    const pointer = listeners.added.find((entry) => entry.target === window && entry.type === "pointermove");
    expect(pointer).toBeDefined();
    expect(pointer!.options).toMatchObject({ passive: true });

    for (const [clientX, clientY] of [
      [5000, -3000],
      [-800, 900],
      [3, 2],
      [0, 0],
    ]) {
      const event = new MouseEvent("pointermove", { clientX, clientY, cancelable: true });
      act(() => {
        window.dispatchEvent(event);
      });
      expect(event.defaultPrevented).toBe(false);
    }

    expect(gsapSpy.quickValues.length).toBeGreaterThan(0);
    expect(gsapSpy.quickValues.some((entry) => Math.abs(entry.value) > 1)).toBe(true);
    for (const entry of gsapSpy.quickValues) {
      expect(["pupil-l", "pupil-r"]).toContain(partName(entry.target));
      expect(Math.abs(entry.value)).toBeLessThanOrEqual(3);
    }
    // Per event and pupil, the combined offset stays within the 3-unit reach.
    for (let i = 0; i + 1 < gsapSpy.quickValues.length; i += 2) {
      const [x, y] = [gsapSpy.quickValues[i]!, gsapSpy.quickValues[i + 1]!];
      if (x.target === y.target && x.property === "x" && y.property === "y") {
        expect(Math.hypot(x.value, y.value)).toBeLessThanOrEqual(3 + 1e-9);
      }
    }
    expect(part(host, "pupil-l")).not.toBeNull();
  });

  it("starts on the 3000ms fallback when no entrance signal arrives", () => {
    vi.useFakeTimers();
    mountHero();
    const gsapSpy = spyGsap();
    render(<MascotMotion />);
    expect(gsapSpy.spies.delayedCall).not.toHaveBeenCalled();
    act(() => {
      vi.advanceTimersByTime(3000);
    });
    expect(gsapSpy.spies.delayedCall).toHaveBeenCalled();
  });

  it("registers no pointermove listener for a coarse pointer and lets the pupils drift instead", () => {
    mountHero();
    const gsapSpy = spyGsap();
    const listeners = spyListeners();

    render(<MascotMotion />);
    enter();

    expect(listeners.added.filter((entry) => entry.type === "pointermove")).toEqual([]);
    expect(gsapSpy.spies.quickTo).not.toHaveBeenCalled();
    // Drift, blink: each waits on a delayed call within its range.
    const delays = gsapSpy.delayed.map((entry) => entry.delay);
    expect(delays.some((delay) => delay >= 2.5 && delay <= 5)).toBe(true);
  });

  it("never targets the h1, tagline, CTAs or demo, and animates opacity only on mouth parts", () => {
    allowFinePointer();
    const host = mountHero();
    const gsapSpy = spyGsap();
    render(<MascotMotion />);
    enter();

    const cta = host.querySelector<HTMLElement>("[data-hero-cta]")!;
    act(() => {
      cta.dispatchEvent(new MouseEvent("pointerenter"));
      cta.dispatchEvent(new MouseEvent("pointerleave"));
      window.dispatchEvent(new CustomEvent(DEMO_BEAT_EVENT, { detail: "saved" }));
      window.dispatchEvent(new MouseEvent("pointermove", { clientX: 40, clientY: 40 }));
    });
    // Run every pending delayed call once (blink, drift, reset); new ones they schedule are not run.
    for (const entry of [...gsapSpy.delayed]) {
      act(() => entry.callback());
    }

    expect(gsapSpy.calls.length).toBeGreaterThan(0);
    const forbidden = [
      host.querySelector("h1")!,
      host.querySelector("p")!,
      ...Array.from(host.querySelectorAll("a")),
      host.querySelector("[data-demo-root]")!,
    ];
    for (const call of gsapSpy.calls) {
      for (const target of call.targets) {
        expect(target.closest("[data-hero-mascot]"), `target ${target.outerHTML.slice(0, 60)}`).not.toBeNull();
        for (const element of forbidden) expect(element.contains(target)).toBe(false);
      }
      if (frames(call.vars).some((f) => "opacity" in f || "autoAlpha" in f)) {
        for (const target of call.targets) expect(MOUTH_PARTS.has(partName(target) ?? "")).toBe(true);
      }
    }
  });

  it("shows wow while the CTA is hovered or focus-visible, happy on the Saved beat, and returns to idle", () => {
    allowFinePointer();
    const host = mountHero();
    const gsapSpy = spyGsap();
    render(<MascotMotion />);
    enter();
    const cta = host.querySelector<HTMLElement>("[data-hero-cta]")!;

    act(() => {
      cta.dispatchEvent(new MouseEvent("pointerenter"));
    });
    expect(callsSetting(gsapSpy.calls, "mouth-open", "opacity", 1)).toHaveLength(1);
    expect(callsSetting(gsapSpy.calls, "mouth-smile", "opacity", 0)).toHaveLength(1);

    act(() => {
      cta.dispatchEvent(new MouseEvent("pointerleave"));
    });
    expect(callsSetting(gsapSpy.calls, "mouth-open", "opacity", 0)).toHaveLength(1);
    expect(callsSetting(gsapSpy.calls, "mouth-smile", "opacity", 1)).toHaveLength(1);

    act(() => {
      cta.focus();
    });
    expect(callsSetting(gsapSpy.calls, "mouth-open", "opacity", 1)).toHaveLength(2);
    act(() => {
      cta.blur();
    });
    expect(callsSetting(gsapSpy.calls, "mouth-open", "opacity", 0)).toHaveLength(2);

    // Another beat is not the Saved beat.
    act(() => {
      window.dispatchEvent(new CustomEvent(DEMO_BEAT_EVENT, { detail: "scan" }));
    });
    expect(callsSetting(gsapSpy.calls, "mouth-grin", "opacity", 1)).toHaveLength(0);
    act(() => {
      window.dispatchEvent(new CustomEvent(DEMO_BEAT_EVENT, { detail: "saved" }));
    });
    expect(callsSetting(gsapSpy.calls, "mouth-grin", "opacity", 1)).toHaveLength(1);
    expect(callsSetting(gsapSpy.calls, "cheek-l", "scale", 1.25)).toHaveLength(1);
    expect(callsSetting(gsapSpy.calls, "body", "y", -8)).toHaveLength(1);

    // An expression resets to idle after 1.2s.
    const reset = gsapSpy.delayed.filter((entry) => entry.delay === 1.2);
    expect(reset.length).toBeGreaterThan(0);
    const idleBefore = callsSetting(gsapSpy.calls, "mouth-open", "opacity", 0).length;
    act(() => reset[reset.length - 1]!.callback());
    expect(callsSetting(gsapSpy.calls, "mouth-open", "opacity", 0).length).toBe(idleBefore + 1);
  });

  it("stops breathing and blinking while paused by the button, off screen or in a hidden tab", async () => {
    const host = mountHero();
    const gsapSpy = spyGsap();
    render(<MascotMotion />);
    enter();

    const breathing = gsapSpy.spies.to.mock.results
      .map((result, index) => ({ tween: result.value as gsap.core.Tween, vars: gsapSpy.spies.to.mock.calls[index]![1] }))
      .find(({ vars }) => vars.repeat === -1 && vars.scaleY === 1.012);
    expect(breathing).toBeDefined();
    expect(breathing!.vars).toMatchObject({ scaleX: 0.996, duration: 2.2, ease: "sine.inOut", yoyo: true });
    const blink = gsapSpy.delayed.find((entry) => entry.delay >= 3 && entry.delay <= 6);
    expect(blink).toBeDefined();
    const idle = () => [breathing!.tween.paused(), blink!.tween.paused()];
    expect(idle()).toEqual([false, false]);

    const toggle = host.querySelector<HTMLElement>("[data-demo-toggle]")!;
    toggle.dataset.state = "paused";
    await act(async () => {});
    expect(idle()).toEqual([true, true]);

    // Manual pause wins over every automatic resume.
    const observer = CapturingObserver.instances.find((o) =>
      o.targets.some((t) => t.hasAttribute("data-hero-mascot")),
    )!;
    expect(observer).toBeDefined();
    act(() => {
      observer.report(true);
      setHidden(false);
    });
    expect(idle()).toEqual([true, true]);

    toggle.dataset.state = "playing";
    await act(async () => {});
    expect(idle()).toEqual([false, false]);

    act(() => observer.report(false));
    expect(idle()).toEqual([true, true]);
    act(() => observer.report(true));
    expect(idle()).toEqual([false, false]);

    act(() => setHidden(true));
    expect(idle()).toEqual([true, true]);
    act(() => setHidden(false));
    expect(idle()).toEqual([false, false]);
  });

  it("keeps the idle loops paused while the Pause button is missing or disabled (WCAG 2.2.2)", async () => {
    const host = mountHero({ toggleDisabled: true });
    const gsapSpy = spyGsap();
    render(<MascotMotion />);
    enter();

    const breathing = gsapSpy.spies.to.mock.results
      .map((result, index) => ({ tween: result.value as gsap.core.Tween, vars: gsapSpy.spies.to.mock.calls[index]![1] }))
      .find(({ vars }) => vars.repeat === -1 && vars.scaleY === 1.012)!;
    const blink = gsapSpy.delayed.find((entry) => entry.delay >= 3 && entry.delay <= 6)!;
    expect([breathing.tween.paused(), blink.tween.paused()]).toEqual([true, true]);

    // The demo chunk arrives and enables its button: the loops start.
    host.querySelector("[data-demo-toggle]")!.removeAttribute("disabled");
    await act(async () => {});
    expect([breathing.tween.paused(), blink.tween.paused()]).toEqual([false, false]);

    // And with no button on the page at all, nothing idles.
    cleanup();
    vi.restoreAllMocks();
    document.body.innerHTML = "";
    const bare = mountHero();
    bare.querySelector("[data-demo-toggle]")!.remove();
    const again = spyGsap();
    render(<MascotMotion />);
    enter();
    const bareBreathing = again.spies.to.mock.results.find(
      (_result, index) => again.spies.to.mock.calls[index]![1].scaleY === 1.012,
    )!.value as gsap.core.Tween;
    expect(bareBreathing.paused()).toBe(true);
  });

  it("removes every listener and observer it added on unmount", async () => {
    allowFinePointer();
    mountHero();
    const listeners = spyListeners();
    const disconnect = vi.spyOn(MutationObserver.prototype, "disconnect");

    const view = render(<MascotMotion />);
    enter();
    expect(listeners.added.some((entry) => entry.target === window && entry.type === "pointermove")).toBe(true);
    view.unmount();

    for (const entry of listeners.added) {
      const match = listeners.removed.find(
        (gone) => gone.target === entry.target && gone.type === entry.type && gone.listener === entry.listener,
      );
      expect(match, `${entry.type} listener removed`).toBeDefined();
    }
    expect(CapturingObserver.instances.length).toBeGreaterThan(0);
    for (const observer of CapturingObserver.instances) expect(observer.disconnected).toBe(true);
    expect(disconnect).toHaveBeenCalled();
  });
});

/** A fake tweener that records every tween and runs delayed calls on a simulated clock. */
function fakeTweener() {
  type FakeTween = MascotTween & { vars: MascotVars; start: number; targets: unknown; killed: boolean };
  let clock = 0;
  const tweens: FakeTween[] = [];
  const queue: { at: number; callback: () => void; tween: FakeTween }[] = [];
  const make = (targets: unknown, vars: MascotVars): FakeTween => {
    const tween: FakeTween = {
      vars,
      targets,
      start: clock,
      killed: false,
      pause: () => tween,
      resume: () => tween,
      kill: () => {
        tween.killed = true;
        return tween;
      },
    };
    return tween;
  };
  const tweener: MascotTweener = {
    to(targets, vars) {
      const tween = make(targets, vars);
      tweens.push(tween);
      return tween;
    },
    set() {
      return undefined;
    },
    quickTo() {
      return () => undefined;
    },
    delayedCall(delay, callback) {
      const tween = make(callback, { delay });
      queue.push({ at: clock + delay, callback, tween });
      return tween;
    },
  };
  /** Runs queued calls in time order until none is left (or a guard time is passed). */
  const run = (guard = 120) => {
    while (queue.length > 0) {
      queue.sort((a, b) => a.at - b.at);
      const next = queue.shift()!;
      if (next.tween.killed) continue;
      if (next.at > guard) return false;
      clock = next.at;
      next.callback();
    }
    return true;
  };
  const end = (tween: FakeTween) => {
    const frames = Array.isArray(tween.vars.keyframes) ? (tween.vars.keyframes as MascotVars[]) : [tween.vars];
    const once = frames.reduce((sum, f) => sum + Number(f.duration ?? 0.5), 0);
    const repeat = Number(tween.vars.repeat ?? 0);
    return tween.start + Number(tween.vars.delay ?? 0) + once * (repeat + 1);
  };
  return { tweener, tweens, queue, run, end, now: () => clock };
}

function mascotSvg(): SVGSVGElement {
  const host = document.createElement("div");
  host.innerHTML = renderToStaticMarkup(<Mascot size={112} mood="hello" />);
  document.body.appendChild(host);
  return host.querySelector("svg")!;
}

describe("mascot-motion recipe", () => {
  it("finds the twelve hooked parts by name, or null when one is missing", () => {
    const svg = mascotSvg();
    const parts = findMascotParts(svg)!;
    expect(parts).not.toBeNull();
    expect(Object.keys(parts).sort()).toEqual([...MASCOT_PART_NAMES].sort());
    for (const name of MASCOT_PART_NAMES) expect(parts[name].getAttribute("data-mascot-part")).toBe(name);

    svg.querySelector('[data-mascot-part="cheek-r"]')!.remove();
    expect(findMascotParts(svg)).toBeNull();
  });

  it("with idleLimitMs 5000 creates no endless tween and ends every idle tween and call by 5s", () => {
    for (let round = 0; round < 20; round += 1) {
      const fake = fakeTweener();
      startMascot(fake.tweener, mascotSvg(), { pointer: false, idleLimitMs: 5000 });
      expect(fake.run()).toBe(true);
      expect(fake.tweens.length).toBeGreaterThan(0);
      for (const tween of fake.tweens) {
        expect(tween.vars.repeat).not.toBe(-1);
        expect(fake.end(tween)).toBeLessThanOrEqual(5 + 1e-9);
      }
      const breathing = fake.tweens.find((tween) => tween.vars.scaleY === 1.012);
      expect(breathing).toBeDefined();
      // An odd repeat with yoyo ends the body at rest.
      expect(Number(breathing!.vars.repeat) % 2).toBe(1);
      expect(breathing!.vars.yoyo).toBe(true);
      document.body.innerHTML = "";
    }
  });

  it("without idleLimitMs breathes endlessly (the hero, under the pause rules)", () => {
    const fake = fakeTweener();
    startMascot(fake.tweener, mascotSvg(), { pointer: false });
    const breathing = fake.tweens.find((tween) => tween.vars.scaleY === 1.012);
    expect(breathing?.vars.repeat).toBe(-1);
  });

  it("stop() kills every tween and pending call it created", () => {
    const fake = fakeTweener();
    const controller = startMascot(fake.tweener, mascotSvg(), { pointer: false });
    controller.express("wow");
    controller.stop();
    for (const tween of fake.tweens) expect(tween.killed).toBe(true);
    for (const entry of fake.queue) expect(entry.tween.killed).toBe(true);
  });

  it("MASCOT_HAPPY plays out and back in 0.6s with no repeat and ends every part at rest", () => {
    const rest: Record<string, [string, number]> = {
      "mouth-grin": ["opacity", 0],
      "cheek-l": ["scale", 1],
      "cheek-r": ["scale", 1],
      body: ["y", 0],
    };
    const peak: Record<string, number> = { "mouth-grin": 1, "cheek-l": 1.25, "cheek-r": 1.25, body: -8 };
    expect(Object.keys(MASCOT_HAPPY).sort()).toEqual(Object.keys(rest).sort());
    for (const [name, [property, value]] of Object.entries(rest)) {
      const { from, to } = MASCOT_HAPPY[name as keyof typeof MASCOT_HAPPY]!;
      expect(from[property]).toBe(value);
      expect(to.repeat).toBeUndefined();
      const keyframes = to.keyframes as MascotVars[];
      expect(keyframes.map((f) => f[property])).toEqual([peak[name], value]);
      const total = keyframes.reduce((sum, f) => sum + Number(f.duration), 0);
      expect(total).toBeCloseTo(0.6, 9);
      expect(keyframes[keyframes.length - 1]!.clearProps).toBeTruthy();
    }
    expect((MASCOT_HAPPY.body!.to.keyframes as MascotVars[])[1]!.ease).toBe("back.out(3)");
  });
});

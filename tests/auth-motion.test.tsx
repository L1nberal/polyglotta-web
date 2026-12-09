// @vitest-environment jsdom
import type { ReactElement } from "react";
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { gsap } from "gsap";
import { NextIntlClientProvider } from "next-intl";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { flatten, loadCatalog } from "./helpers";
import { installMotionStubs, setReducedMotion } from "./helpers-motion";

// VerificationCard asks the API for the resend cooldown on entry; never reach
// a real server from jsdom.
beforeEach(() => {
  vi.stubGlobal(
    "fetch",
    vi.fn(async () => new Response(JSON.stringify({ retryAfterSeconds: 0 }), { status: 200 })),
  );
});
afterEach(() => {
  vi.unstubAllGlobals();
});

/**
 * AuthMotion end to end (D-25, UI-SPEC Scene 8, U1-U3 and O1-O2): real GSAP in jsdom, the real
 * AuthShell, AuthCard, VerificationCard and LanguageWizard with the same mocks the auth tests use.
 */

vi.mock("@/lib/auth-client", () => ({
  authClient: {
    signUp: { email: vi.fn() },
    signIn: { email: vi.fn(), social: vi.fn() },
    sendVerificationEmail: vi.fn(),
    signOut: vi.fn(),
  },
}));
vi.mock("next/navigation", () => ({
  useRouter: () => ({ replace: vi.fn(), refresh: vi.fn() }),
  redirect: vi.fn(),
}));
vi.mock("next-intl/server", () => ({
  getTranslations: async () => (key: string) => key,
  setRequestLocale: vi.fn(),
}));
vi.mock("@/lib/server-session", () => ({
  getServerSession: async () => ({
    status: "ok",
    profile: { onboardingCompleted: false, nativeLanguage: null },
  }),
}));

// Import the motion module only after the matchMedia stub exists (gsap.matchMedia reads it on mount).
installMotionStubs();
const { default: AuthMotion } = await import("@/features/motion/AuthMotion");
const { authClient } = await import("@/lib/auth-client");
const { default: SignInPage } = await import("@/app/[locale]/(auth)/sign-in/page");
const { default: SignUpPage } = await import("@/app/[locale]/(auth)/signup/page");
const { default: OnboardingPage } = await import("@/app/[locale]/(auth)/onboarding/page");

const en = flatten(loadCatalog("en"));
const REST_PROPS = ["transform", "opacity", "translate", "rotate", "scale"];
const signUpMock = authClient.signUp.email as unknown as ReturnType<typeof vi.fn>;

function withIntl(element: ReactElement) {
  return (
    <NextIntlClientProvider locale="en" messages={loadCatalog("en")} timeZone="UTC">
      {element}
    </NextIntlClientProvider>
  );
}

async function pageElement(Page: typeof SignInPage | typeof OnboardingPage): Promise<ReactElement> {
  return withIntl(await Page({ params: Promise.resolve({ locale: "en" }) }));
}

/** Render a page and return its container. */
async function renderPage(Page: typeof SignInPage | typeof OnboardingPage, container?: HTMLElement) {
  const element = await pageElement(Page);
  return render(element, container ? { container } : undefined).container;
}

/** Mount AuthMotion the way the loader does, with `performance.now()` pinned to `now` ms. */
function mountMotion(now = 100) {
  const stub = vi.spyOn(performance, "now").mockReturnValue(now);
  try {
    return render(<AuthMotion />);
  } finally {
    stub.mockRestore();
  }
}

/** Let the MutationObserver callback run (it is a microtask). */
async function flush(): Promise<void> {
  await act(async () => {
    await Promise.resolve();
    await Promise.resolve();
  });
}

/** Jump GSAP's clock past every tween. */
function finishTweens(seconds = 10): void {
  gsap.globalTimeline.time(gsap.globalTimeline.time() + seconds);
}

function targetsOf(call: unknown[]): Element[] {
  const targets = call[0];
  const list = Array.isArray(targets) ? targets : [targets];
  return list.filter((item): item is Element => item instanceof Element);
}

type Call = unknown[];
const callsFor = (spy: { mock: { calls: Call[] } }, node: Element): Call[] =>
  spy.mock.calls.filter((call) => targetsOf(call).includes(node));

/** The calls that are not the mascot's own life (those target [data-mascot-part] nodes): scene tweens. */
const sceneCalls = (spy: { mock: { calls: unknown[][] } }): unknown[][] =>
  spy.mock.calls.filter((call) => !targetsOf(call).some((node) => node.hasAttribute("data-mascot-part")));

function hasRestState(node: Element): boolean {
  return REST_PROPS.every((prop) => (node as HTMLElement).style.getPropertyValue(prop) === "");
}

let constructed = 0;
let disconnected = 0;
const RealObserver = globalThis.MutationObserver;

class CountingObserver extends RealObserver {
  constructor(callback: MutationCallback) {
    super(callback);
    constructed += 1;
  }
  disconnect(): void {
    disconnected += 1;
    super.disconnect();
  }
}

/**
 * jsdom has no layout, so every element reports offsetParent null. GSAP answers that by detaching and
 * re-attaching the element it is measuring, which in jsdom drops focus. In a browser a rendered element
 * has an offsetParent and is never detached, so the tests give it one.
 */
const realOffsetParent = Object.getOwnPropertyDescriptor(HTMLElement.prototype, "offsetParent");

beforeEach(() => {
  Object.defineProperty(HTMLElement.prototype, "offsetParent", {
    configurable: true,
    get(this: HTMLElement) {
      return this.parentElement;
    },
  });
  installMotionStubs();
  setReducedMotion(false);
  constructed = 0;
  disconnected = 0;
  globalThis.MutationObserver = CountingObserver;
  signUpMock.mockReset();
});

afterEach(() => {
  if (realOffsetParent) Object.defineProperty(HTMLElement.prototype, "offsetParent", realOffsetParent);
  gsap.globalTimeline.resume();
  cleanup();
  document.body.innerHTML = "";
  globalThis.MutationObserver = RealObserver;
  vi.restoreAllMocks();
});

describe("AuthMotion (U1 greet)", () => {
  it("renders nothing", () => {
    const { container } = render(<AuthMotion />);
    expect(container.innerHTML).toBe("");
  });

  it("pulses the card, bounces the mascot and pops then floats the bubbles, all within 5 s", async () => {
    const root = await renderPage(SignUpPage);
    const to = vi.spyOn(gsap, "to");
    const fromTo = vi.spyOn(gsap, "fromTo");
    mountMotion();

    const card = root.querySelector('[data-motion="auth-card"]')!;
    const mascot = root.querySelector('[data-motion="auth-mascot"]')!;
    const bubbles = Array.from(root.querySelectorAll('[data-motion="auth-bubble"]'));
    expect(bubbles).toHaveLength(3);

    const pulse = callsFor(to, card);
    expect(pulse).toHaveLength(1);
    const pulseFrames = (pulse[0]![1] as { keyframes: { scale: number; duration: number }[] }).keyframes;
    expect(pulseFrames.map((frame) => frame.scale)).toEqual([1.015, 1]);
    expect(pulseFrames.reduce((sum, frame) => sum + frame.duration, 0)).toBeCloseTo(0.4, 5);

    const bounce = callsFor(to, mascot);
    expect(bounce).toHaveLength(1);
    const bounceFrames = (bounce[0]![1] as { keyframes: { y: number; duration: number }[] }).keyframes;
    expect(bounceFrames.map((frame) => frame.y)).toEqual([-8, 0]);
    expect(bounceFrames.reduce((sum, frame) => sum + frame.duration, 0)).toBeCloseTo(0.45, 5);

    let longest = 0;
    for (const bubble of bubbles) {
      const calls = callsFor(fromTo, bubble);
      expect(calls).toHaveLength(2);
      const pop = calls.find((call) => "scale" in (call[1] as object))!;
      const float = calls.find((call) => "y" in (call[1] as object))!;
      expect(pop[1]).toMatchObject({ scale: 0.8 });
      expect(float[2]).toMatchObject({ y: -6, yoyo: true, repeat: 3 });
      for (const call of calls) {
        const to = call[2] as { delay: number; duration: number; repeat?: number };
        longest = Math.max(longest, to.delay + to.duration * (1 + (to.repeat ?? 0)));
      }
    }
    expect(longest).toBeLessThanOrEqual(5);

    // The whole greet is finished (and clean) once 5 s have passed.
    finishTweens(5);
    for (const node of [card, mascot, ...bubbles]) expect((node as HTMLElement).getAttribute("style") ?? "").toBe("");
  });

  it("keeps the float alive past the first leg: the fail-safe timer covers every repeat", async () => {
    await renderPage(SignUpPage);
    const timers = vi.spyOn(globalThis, "setTimeout");
    mountMotion();
    const delays = timers.mock.calls.map((call) => Number(call[1])).filter((ms) => ms >= 3000);
    // 0.5 s start + 0.3 s stagger + four 0.8 s legs = 4.0 s, plus the 500 ms fail-safe margin.
    expect(Math.max(...delays)).toBeGreaterThanOrEqual(4500);
    expect(Math.max(...delays)).toBeLessThan(5500);
  });

  it("does not pulse when a field already has focus before mount", async () => {
    const root = await renderPage(SignUpPage);
    root.querySelector<HTMLInputElement>("input")!.focus();
    const to = vi.spyOn(gsap, "to");
    const fromTo = vi.spyOn(gsap, "fromTo");
    mountMotion();
    // Scene tweens only: the mascot's own life (M9) starts whatever the greet rules say.
    expect(sceneCalls(to)).toHaveLength(0);
    expect(fromTo).not.toHaveBeenCalled();
  });

  it("does not pulse a card that holds focus, but the mascot still bounces", async () => {
    const root = await renderPage(SignInPage);
    root.querySelector<HTMLButtonElement>('button[type="submit"]')!.focus();
    const to = vi.spyOn(gsap, "to");
    mountMotion();
    const card = root.querySelector('[data-motion="auth-card"]')!;
    const mascot = root.querySelector('[data-motion="auth-mascot"]')!;
    expect(callsFor(to, card)).toHaveLength(0);
    expect(callsFor(to, mascot)).toHaveLength(1);
  });

  it("greets nothing once the greet window has passed", async () => {
    await renderPage(SignUpPage);
    const to = vi.spyOn(gsap, "to");
    const fromTo = vi.spyOn(gsap, "fromTo");
    mountMotion(3000);
    // Scene tweens only: the mascot's own life (M9) is not a greet and is not limited to the window.
    expect(sceneCalls(to)).toHaveLength(0);
    expect(fromTo).not.toHaveBeenCalled();
  });

  it("is finished by the first key press without reading or preventing it", async () => {
    const root = await renderPage(SignUpPage);
    mountMotion();
    const card = root.querySelector<HTMLElement>('[data-motion="auth-card"]')!;
    const input = root.querySelector<HTMLInputElement>("input")!;

    const key = new KeyboardEvent("keydown", { key: "a", bubbles: true, cancelable: true });
    const read = vi.spyOn(key, "key", "get");
    act(() => {
      input.dispatchEvent(key);
    });
    expect(key.defaultPrevented).toBe(false);
    expect(read).not.toHaveBeenCalled();
    // The first key lands the pulse, the bounce and every mid-float bubble on their rest pose at once.
    expect(hasRestState(card)).toBe(true);
    for (const node of root.querySelectorAll('[data-motion="auth-mascot"], [data-motion="auth-bubble"]')) {
      expect(hasRestState(node)).toBe(true);
    }

    fireEvent.change(input, { target: { value: "Ada" } });
    expect(input.value).toBe("Ada");
  });

  it("refuses an endless repeat: a decoration repeats at most three times and content never repeats", async () => {
    const { observeScenes } = await import("@/features/motion/observe-scenes");
    const calls: Record<string, unknown>[] = [];
    const tween = { progress: () => tween, kill: () => tween };
    const tweener = {
      fromTo: (_targets: unknown, _from: unknown, to: Record<string, unknown>) => (calls.push(to), tween),
      to: (_targets: unknown, vars: Record<string, unknown>) => (calls.push(vars), tween),
      set: () => undefined,
      killTweensOf: () => undefined,
    };
    document.body.innerHTML = `<div data-motion="probe"></div>`;
    const stop = observeScenes({
      root: document.body,
      tweener,
      startedAt: 0,
      recipes: [
        {
          id: "probe",
          hook: "probe",
          present(node, api) {
            api.decorate(node, { y: 0 }, { y: -6, repeat: -1, yoyo: true });
            api.decorate(node, { y: 0 }, { y: -6, repeat: 99 });
            api.enter(node, { y: 8 }, { repeat: 2 });
          },
        },
      ],
    });
    stop();
    expect(calls.map((vars) => vars.repeat)).toEqual([0, 3, undefined]);
  });
});

describe("AuthMotion (U2 card enter, U3 tab switch)", () => {
  it("enters an auth card inserted by client navigation from y 32, scale 0.97, opacity 0 and leaves its fields alone", async () => {
    mountMotion();
    const fromTo = vi.spyOn(gsap, "fromTo");
    const host = document.createElement("div");
    document.body.append(host);
    const root = await renderPage(SignInPage, host);
    await flush();

    const card = root.querySelector('[data-motion="auth-card"]')!;
    const calls = callsFor(fromTo, card);
    expect(calls).toHaveLength(1);
    expect(calls[0]![1]).toMatchObject({ y: 32, scale: 0.97, opacity: 0 });
    expect(calls[0]![2]).toMatchObject({ duration: 0.45, ease: "back.out(1.4)" });
    // Fields inside an entering card ride along with it.
    for (const field of root.querySelectorAll('[data-motion="auth-field"]')) {
      expect(callsFor(fromTo, field)).toHaveLength(0);
    }
    finishTweens();
    expect(hasRestState(card)).toBe(true);
  });

  it("slides the new fields in from x 16 on a tab switch and never tweens an input", async () => {
    const root = await renderPage(SignInPage);
    mountMotion();
    const fromTo = vi.spyOn(gsap, "fromTo");
    const to = vi.spyOn(gsap, "to");

    fireEvent.mouseDown(screen.getByRole("tab", { name: en["auth.tabs.signup"] }), { button: 0, ctrlKey: false });
    await flush();

    const wrappers = Array.from(root.querySelectorAll('[data-motion="auth-field"]'));
    expect(wrappers).toHaveLength(3);
    const calls = fromTo.mock.calls.filter((call) => targetsOf(call).some((node) => wrappers.includes(node)));
    expect(calls).toHaveLength(1);
    expect(targetsOf(calls[0]!)).toEqual(wrappers);
    expect(calls[0]![1]).toMatchObject({ x: 16, opacity: 0.2 });
    expect(calls[0]![2]).toMatchObject({ duration: 0.25, stagger: 0.04 });

    const inputs = Array.from(root.querySelectorAll("input"));
    for (const call of [...fromTo.mock.calls, ...to.mock.calls]) {
      for (const node of targetsOf(call)) expect(inputs).not.toContain(node);
    }
    finishTweens();
    for (const input of inputs) expect(hasRestState(input)).toBe(true);
    for (const wrapper of wrappers) expect(hasRestState(wrapper)).toBe(true);
  });

  it("enters the verification card and pops its mascot when the verification state appears", async () => {
    signUpMock.mockResolvedValue({ error: null });
    const root = await renderPage(SignUpPage);
    mountMotion(3000); // no greet: only the client-side state change is under test
    const fromTo = vi.spyOn(gsap, "fromTo");

    fireEvent.change(root.querySelector("#signup-name")!, { target: { value: "Ada" } });
    fireEvent.change(root.querySelector("#signup-email")!, { target: { value: "ada@example.com" } });
    fireEvent.change(root.querySelector("#signup-password")!, { target: { value: "correct-horse" } });
    fireEvent.submit(root.querySelector("form")!);

    await waitFor(() => expect(root.querySelector('[data-motion="verify-card"]')).not.toBeNull());
    await flush();

    const card = root.querySelector('[data-motion="verify-card"]')!;
    const mascot = root.querySelector('[data-motion="verify-mascot"]')!;
    expect(callsFor(fromTo, card)[0]![1]).toMatchObject({ y: 32, scale: 0.97, opacity: 0 });
    expect(callsFor(fromTo, card)[0]![2]).toMatchObject({ duration: 0.45, ease: "back.out(1.4)" });
    expect(callsFor(fromTo, mascot)[0]![1]).toMatchObject({ scale: 0.5 });
    finishTweens();
    expect(hasRestState(card)).toBe(true);
    expect(hasRestState(mascot)).toBe(true);
  });

  it("never blocks typing: input events are not prevented while a tween runs", async () => {
    const root = await renderPage(SignInPage);
    mountMotion();
    const input = root.querySelector<HTMLInputElement>("#login-email")!;
    for (const type of ["keydown", "pointerdown"]) {
      const event = new Event(type, { bubbles: true, cancelable: true });
      act(() => {
        input.dispatchEvent(event);
      });
      expect(event.defaultPrevented).toBe(false);
    }
  });
});

describe("AuthMotion (reduced motion and cleanup)", () => {
  it("creates no observer and no tween under reduced motion", async () => {
    setReducedMotion(true);
    await renderPage(SignUpPage);
    const to = vi.spyOn(gsap, "to");
    const fromTo = vi.spyOn(gsap, "fromTo");
    mountMotion();
    expect(constructed).toBe(0);
    expect(to).not.toHaveBeenCalled();
    expect(fromTo).not.toHaveBeenCalled();
  });

  it("reverts through matchMedia when reduced motion turns on while the page is open", async () => {
    await renderPage(SignUpPage);
    mountMotion();
    expect(constructed).toBe(1);
    await new Promise((resolve) => setTimeout(resolve, 10));
    act(() => setReducedMotion(true));
    expect(disconnected).toBe(1);
  });

  it("disconnects the observer on unmount and leaves every node at rest", async () => {
    const root = await renderPage(SignUpPage);
    const view = mountMotion();
    const nodes = Array.from(root.querySelectorAll('[data-motion^="auth-"]'));
    expect(constructed).toBe(1);
    view.unmount();
    expect(disconnected).toBe(1);
    // Unmounting mid-float lands every decoration on its rest pose (rule 10), not at the top of a float leg.
    for (const node of nodes) expect(hasRestState(node), node.outerHTML.slice(0, 80)).toBe(true);
  });
});

describe("AuthMotion (O1 onboarding greet, O2 step transition)", () => {
  const choicesOf = (root: HTMLElement) => Array.from(root.querySelectorAll<HTMLElement>('[data-motion="wizard-choice"]'));
  const pillsOf = (root: HTMLElement) => Array.from(root.querySelectorAll<HTMLElement>('[data-motion="progress-pill"]'));

  it("hops the three choices (stagger 0.07) and pops the pills and both blobs within the greet window, never the header", async () => {
    const root = await renderPage(OnboardingPage);
    const to = vi.spyOn(gsap, "to");
    const fromTo = vi.spyOn(gsap, "fromTo");
    mountMotion();

    const choices = choicesOf(root);
    const pills = pillsOf(root);
    const blobs = Array.from(root.querySelectorAll<HTMLElement>('[data-motion="wizard-blob"]'));
    expect(choices).toHaveLength(3);
    expect(pills).toHaveLength(2);
    expect(blobs).toHaveLength(2);

    const hop = to.mock.calls.find((call) => targetsOf(call).includes(choices[0]!))!;
    expect(targetsOf(hop)).toEqual(choices);
    const hopVars = hop[1] as { stagger: number; keyframes: { y: number; duration: number }[] };
    expect(hopVars.stagger).toBe(0.07);
    expect(hopVars.keyframes.map((frame) => frame.y)).toEqual([-6, 0]);
    expect(hopVars.keyframes.reduce((sum, frame) => sum + frame.duration, 0)).toBeCloseTo(0.4, 5);

    const pillPop = fromTo.mock.calls.find((call) => targetsOf(call).includes(pills[0]!))!;
    expect(targetsOf(pillPop)).toEqual(pills);
    expect(pillPop[1]).toMatchObject({ scale: 0.8 });
    for (const blob of blobs) expect(callsFor(fromTo, blob)[0]![1]).toMatchObject({ scale: 0.8 });

    const header = root.querySelector("header")!;
    for (const call of [...to.mock.calls, ...fromTo.mock.calls]) {
      for (const node of targetsOf(call)) expect(header.contains(node)).toBe(false);
    }

    finishTweens(5);
    for (const node of [...choices, ...pills, ...blobs]) expect(hasRestState(node), node.outerHTML.slice(0, 60)).toBe(true);
  });

  it("slides the choices in from x 24 going forward while the focused button stays the same node", async () => {
    const root = await renderPage(OnboardingPage);
    mountMotion(3000); // the step transition is not a greet: it works after the window too
    const choices = choicesOf(root);
    const wizard = root.querySelector('[data-motion="wizard"]')!;
    const fromTo = vi.spyOn(gsap, "fromTo");

    choices[0]!.focus();
    expect(document.activeElement).toBe(choices[0]);
    fireEvent.click(choices[0]!);
    await flush();

    expect(wizard.getAttribute("data-step")).toBe("2");
    expect(document.activeElement).toBe(choices[0]);
    expect(choicesOf(root)).toEqual(choices);

    const slide = fromTo.mock.calls.find((call) => targetsOf(call).includes(choices[0]!))!;
    expect(targetsOf(slide)).toEqual(choices);
    expect(slide[1]).toMatchObject({ x: 24, opacity: 0.2 });
    expect(slide[2]).toMatchObject({ duration: 0.3, stagger: 0.06 });

    const pills = pillsOf(root);
    expect(callsFor(fromTo, pills[1]!)[0]![1]).toMatchObject({ scaleX: 0.3 });
    expect(callsFor(fromTo, pills[0]!)).toHaveLength(0);
    for (const call of fromTo.mock.calls) {
      expect(targetsOf(call).some((node) => root.querySelector("h1")!.contains(node) || node.closest("header"))).toBe(false);
    }

    finishTweens();
    for (const node of [...choices, ...pills]) expect(hasRestState(node)).toBe(true);
    expect(document.activeElement).toBe(choices[0]);
  });

  it("slides back in from x -24 going back", async () => {
    const root = await renderPage(OnboardingPage);
    mountMotion(3000);
    const choices = choicesOf(root);
    fireEvent.click(choices[0]!);
    await flush();
    finishTweens();

    const fromTo = vi.spyOn(gsap, "fromTo");
    fireEvent.click(screen.getByRole("button", { name: en["onboarding.back"] }));
    await flush();

    expect(root.querySelector('[data-motion="wizard"]')!.getAttribute("data-step")).toBe("1");
    const slide = fromTo.mock.calls.find((call) => targetsOf(call).includes(choices[0]!))!;
    expect(slide[1]).toMatchObject({ x: -24, opacity: 0.2 });
    expect(callsFor(fromTo, pillsOf(root)[0]!)[0]![1]).toMatchObject({ scaleX: 0.3 });
  });

  it("never moves or styles the error text, and never tweens a node that holds it", async () => {
    const root = await renderPage(OnboardingPage);
    mountMotion(3000);
    const choices = choicesOf(root);
    fireEvent.click(choices[0]!);
    await flush();
    finishTweens();

    const fromTo = vi.spyOn(gsap, "fromTo");
    const to = vi.spyOn(gsap, "to");
    fireEvent.click(choices[0]!); // same language as target: the inline error
    await flush();

    const alert = screen.getByRole("alert");
    expect(alert.textContent).toBe(en["onboarding.errors.sameLanguage"]);
    expect(alert.getAttribute("style")).toBeNull();
    for (const call of [...fromTo.mock.calls, ...to.mock.calls]) {
      for (const node of targetsOf(call)) expect(node.contains(alert)).toBe(false);
    }
  });

  it("creates nothing under reduced motion", async () => {
    setReducedMotion(true);
    const root = await renderPage(OnboardingPage);
    const to = vi.spyOn(gsap, "to");
    const fromTo = vi.spyOn(gsap, "fromTo");
    mountMotion();
    fireEvent.click(choicesOf(root)[0]!);
    await flush();
    expect(constructed).toBe(0);
    expect(to).not.toHaveBeenCalled();
    expect(fromTo).not.toHaveBeenCalled();
  });
});

describe("AuthMotion (M9 auth mascot life, D-37)", () => {
  /** Answer `(hover: hover) and (pointer: fine)` with true, like a laptop with a mouse. */
  function allowFinePointer() {
    const stub = window.matchMedia;
    window.matchMedia = ((query: string) => {
      const list = stub(query);
      return /pointer:\s*fine/.test(query) ? { ...list, matches: true } : list;
    }) as typeof window.matchMedia;
  }

  const isPart = (node: Element) => node.hasAttribute("data-mascot-part");
  const part = (root: HTMLElement, name: string) => root.querySelector(`[data-mascot-part="${name}"]`)!;
  /** The tweens a spy saw that target mascot parts, with their vars. */
  const partCalls = (spy: { mock: { calls: Call[] } }) => spy.mock.calls.filter((call) => targetsOf(call).some(isPart));
  const pointerMoves = (spy: { mock: { calls: Call[] } }) => spy.mock.calls.filter((call) => call[0] === "pointermove");

  it("gives the pupils pointer eyes on a fine pointer: a passive window listener, quickTo, a 3 unit reach", async () => {
    allowFinePointer();
    const root = await renderPage(SignInPage);
    const quickTo = vi.spyOn(gsap, "quickTo");
    const listen = vi.spyOn(window, "addEventListener");
    mountMotion();

    const pupils = [part(root, "pupil-l"), part(root, "pupil-r")];
    const driven = quickTo.mock.calls.map((call) => `${(call[0] as Element).getAttribute("data-mascot-part")}:${String(call[1])}`);
    expect(driven.sort()).toEqual(["pupil-l:x", "pupil-l:y", "pupil-r:x", "pupil-r:y"]);

    const moves = pointerMoves(listen);
    expect(moves).toHaveLength(1);
    expect(moves[0]![2]).toMatchObject({ passive: true });

    const event = new Event("pointermove", { bubbles: true, cancelable: true }) as Event & { clientX: number; clientY: number };
    Object.assign(event, { clientX: 500, clientY: -300 });
    act(() => {
      window.dispatchEvent(event);
    });
    expect(event.defaultPrevented).toBe(false);
    finishTweens();
    for (const pupil of pupils) {
      const x = Number(gsap.getProperty(pupil, "x"));
      const y = Number(gsap.getProperty(pupil, "y"));
      expect(Math.hypot(x, y)).toBeGreaterThan(1);
      expect(Math.hypot(x, y)).toBeLessThanOrEqual(3.0001);
    }
  });

  it("adds no pointermove listener and no quickTo on a coarse pointer", async () => {
    await renderPage(SignInPage);
    const quickTo = vi.spyOn(gsap, "quickTo");
    const listen = vi.spyOn(window, "addEventListener");
    mountMotion();
    expect(pointerMoves(listen)).toHaveLength(0);
    expect(quickTo).not.toHaveBeenCalled();
  });

  it("blinks and breathes with finite repeats that all end within 5 s, then schedules nothing more", async () => {
    allowFinePointer();
    const root = await renderPage(SignInPage);
    // The shortest waits: the first blink at 3 s, and the next one (6 s) would end after the limit.
    vi.spyOn(Math, "random").mockReturnValue(0);
    const to = vi.spyOn(gsap, "to");
    const base = gsap.globalTimeline.time();
    mountMotion();
    gsap.globalTimeline.pause();
    const step = (seconds: number) => {
      const from = gsap.globalTimeline.time();
      for (let at = 0.05; at <= seconds + 1e-9; at += 0.05) gsap.globalTimeline.time(from + at);
    };
    step(6);

    const body = part(root, "body");
    const shape = (call: Call) => call[1] as { scaleY?: number; repeat?: number };
    const idle = partCalls(to).filter((call) => shape(call).scaleY !== undefined);
    const breathing = idle.filter((call) => targetsOf(call).includes(body));
    const blinks = idle.filter((call) => !targetsOf(call).includes(body));
    expect(breathing).toHaveLength(1);
    expect(blinks).toHaveLength(1);
    for (const call of idle) {
      const repeat = shape(call).repeat;
      expect(repeat === undefined || (Number.isFinite(repeat) && repeat >= 0)).toBe(true);
      const tween = to.mock.results[to.mock.calls.findIndex((entry) => (entry as unknown) === call)]!.value as gsap.core.Tween;
      expect(tween.endTime() - base).toBeLessThanOrEqual(5.0001);
    }

    // Nothing new is created for the next ten seconds.
    const seen = to.mock.calls.length;
    step(10);
    expect(to.mock.calls.length).toBe(seen);
  });

  it("keeps the pointer eyes alive after the idle loops have ended, and moves no input, button or form", async () => {
    allowFinePointer();
    const root = await renderPage(SignInPage);
    const to = vi.spyOn(gsap, "to");
    const fromTo = vi.spyOn(gsap, "fromTo");
    mountMotion();
    finishTweens(20);
    const pupil = part(root, "pupil-l");
    const event = new Event("pointermove", { bubbles: true }) as Event & { clientX: number; clientY: number };
    Object.assign(event, { clientX: 100, clientY: 0 });
    act(() => {
      window.dispatchEvent(event);
    });
    finishTweens();
    expect(Number(gsap.getProperty(pupil, "x"))).toBeGreaterThan(1);

    const blocked = Array.from(root.querySelectorAll("input, button, form, [role='combobox']"));
    for (const call of [...to.mock.calls, ...fromTo.mock.calls]) {
      for (const node of targetsOf(call)) expect(blocked).not.toContain(node);
    }
  });

  it("creates no mascot tween, listener or delayed call under reduced motion", async () => {
    allowFinePointer();
    setReducedMotion(true);
    await renderPage(SignInPage);
    const to = vi.spyOn(gsap, "to");
    const quickTo = vi.spyOn(gsap, "quickTo");
    const delayedCall = vi.spyOn(gsap, "delayedCall");
    const listen = vi.spyOn(window, "addEventListener");
    mountMotion();
    expect(to).not.toHaveBeenCalled();
    expect(quickTo).not.toHaveBeenCalled();
    expect(delayedCall).not.toHaveBeenCalled();
    expect(pointerMoves(listen)).toHaveLength(0);
  });

  it("removes its pointer listener on unmount and when reduced motion turns on", async () => {
    allowFinePointer();
    await renderPage(SignInPage);
    const listen = vi.spyOn(window, "addEventListener");
    const unlisten = vi.spyOn(window, "removeEventListener");
    const view = mountMotion();
    const added = pointerMoves(listen)[0]![1];
    view.unmount();
    expect(pointerMoves(unlisten).map((call) => call[1])).toContain(added);

    cleanup();
    await renderPage(SignInPage);
    listen.mockClear();
    unlisten.mockClear();
    mountMotion();
    const again = pointerMoves(listen)[0]![1];
    await new Promise((resolve) => setTimeout(resolve, 10));
    act(() => setReducedMotion(true));
    expect(pointerMoves(unlisten).map((call) => call[1])).toContain(again);
  });
});

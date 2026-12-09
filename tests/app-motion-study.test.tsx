// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { ReactElement } from "react";
import { NextIntlClientProvider, createTranslator } from "next-intl";
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { gsap } from "gsap";
import { loadCatalog } from "./helpers";
import { installMotionStubs, setReducedMotion } from "./helpers-motion";

/**
 * Study with the app motion engine mounted next to the real StudySession (D-25, UI-SPEC Scene 8):
 * S1 next card, S2 flip to answer. Typing, IME Enter, rating keys and every focus move must behave
 * exactly as without motion. Real GSAP in jsdom; the study API is mocked like in study-session.test.
 */

vi.mock("next/navigation", () => ({
  useRouter: () => ({ refresh: vi.fn(), push: vi.fn() }),
}));
vi.mock("@/features/study/study-api", () => ({
  browserTimeZone: () => "Asia/Ho_Chi_Minh",
  fetchNextCard: vi.fn(),
  postReview: vi.fn(),
}));

import { fetchNextCard, postReview } from "@/features/study/study-api";
import { StudySession } from "@/features/study/StudySession";
import type { StudyCard, StudyCounts } from "@/features/study/types";

// Import the motion module only after the matchMedia stub exists.
installMotionStubs();
// jsdom has no layout, so offsetParent is always null; GSAP then re-parents the element it measures,
// which blurs a focused input inside it. Browsers never do that: answer like a laid-out page.
Object.defineProperty(HTMLElement.prototype, "offsetParent", {
  configurable: true,
  get() {
    return (this as HTMLElement).parentNode;
  },
});
const { default: AppMotion } = await import("@/features/motion/AppMotion");

const fetchNextMock = fetchNextCard as unknown as ReturnType<typeof vi.fn>;
const postReviewMock = postReview as unknown as ReturnType<typeof vi.fn>;

type Translate = (key: string, values?: Record<string, string | number>) => string;

function translator(namespace: string): Translate {
  return createTranslator({ locale: "en", messages: loadCatalog("en"), namespace }) as unknown as Translate;
}

const t = translator("study");

const COUNTS: StudyCounts = { new: 2, learning: 0, review: 1 };

function studyCard(over: Partial<StudyCard> = {}): StudyCard {
  return {
    id: "card-1",
    word: "go",
    lemma: "go",
    surface: "went",
    pos: "verb",
    cefr: null,
    meaning: "đi",
    phonetic: null,
    example: "She went to school yesterday.",
    reps: 0,
    ...over,
  };
}

function nextBody(card: StudyCard | null, counts: StudyCounts = COUNTS) {
  return card
    ? { ok: true, card, counts }
    : {
        ok: true,
        card: null,
        counts: { new: 0, learning: 0, review: 0 },
        emptyReason: "finished",
        summary: { studied: 3, correctPercent: 67, nextDue: null },
      };
}

function wrap(element: ReactElement) {
  return (
    <NextIntlClientProvider locale="en" messages={loadCatalog("en")} timeZone="UTC">
      {element}
    </NextIntlClientProvider>
  );
}

type Language = "vi" | "en" | "zh";

function renderWithMotion(targetLanguage: Language = "en", nativeLanguage: Language = "vi") {
  return render(
    wrap(
      <>
        <AppMotion />
        <StudySession
          collectionId="col-1"
          displayName="Travel"
          locale="en"
          targetLanguage={targetLanguage}
          nativeLanguage={nativeLanguage}
        />
      </>,
    ),
  );
}

function answerInput() {
  return screen.getByLabelText(t("answer.label")) as HTMLInputElement;
}

function ratingName(key: "again" | "hard" | "good" | "easy", number: number) {
  return t("rating.buttonLabel", { rating: t(`rating.${key}`), key: number });
}

/** Let the MutationObserver callback run (it is a microtask). */
async function flush(): Promise<void> {
  await act(async () => {
    await Promise.resolve();
    await Promise.resolve();
  });
}

async function renderFirstCard(card: StudyCard = studyCard()) {
  fetchNextMock.mockResolvedValueOnce(nextBody(card));
  const view = renderWithMotion();
  await screen.findByLabelText(t("answer.label"));
  await flush();
  return view;
}

function pressEnter(init: Record<string, unknown> = {}) {
  return fireEvent.keyDown(answerInput(), { key: "Enter", ...init });
}

/** Answer the first card and land on the reveal (a correct answer suggests Good). */
async function revealFirstCard(typed = "went") {
  await renderFirstCard();
  fireEvent.change(answerInput(), { target: { value: typed } });
  pressEnter();
  await screen.findByRole("group", { name: t("rating.label") });
  await flush();
}

function finishTweens(): void {
  gsap.globalTimeline.time(gsap.globalTimeline.time() + 10);
}

/** The first target list of the first call whose targets include the node. */
function callFor(spy: { mock: { calls: unknown[][] } }, node: Element): unknown[] | undefined {
  return spy.mock.calls.find(([targets]) => (Array.isArray(targets) ? targets.includes(node) : targets === node));
}

/** Every element a tweener spy was called with, flattened. */
function tweened(spy: { mock: { calls: unknown[][] } }): Element[] {
  return spy.mock.calls.flatMap(([targets]) => {
    const list = Array.isArray(targets) ? targets : [targets];
    return list.filter((item): item is Element => item instanceof Element);
  });
}

function inline(element: Element, prop: string): string {
  return (element as HTMLElement).style.getPropertyValue(prop);
}

const promptCard = () => document.querySelector<HTMLElement>('[data-motion="study-prompt"]')!;
const revealWrapper = () => document.querySelector<HTMLElement>('[data-motion="study-reveal"]')!;

beforeEach(() => {
  installMotionStubs();
  setReducedMotion(false);
  // Tweens stay where they start until a test finishes them (or a key does).
  gsap.globalTimeline.pause();
  fetchNextMock.mockReset();
  postReviewMock.mockReset();
});

afterEach(() => {
  gsap.globalTimeline.resume();
  cleanup();
  document.body.innerHTML = "";
  vi.restoreAllMocks();
});

describe("S1: the next card slides in and the input still takes focus", () => {
  it("tweens the prompt card from x 24 / opacity 0, never the input, and the input has focus right after mount", async () => {
    const fromTo = vi.spyOn(gsap, "fromTo");
    await renderFirstCard();

    const call = callFor(fromTo, promptCard());
    expect(call).toBeDefined();
    expect(call![1]).toMatchObject({ x: 24, opacity: 0 });
    expect(call![2]).toMatchObject({ duration: 0.3, ease: "power2.out" });
    expect(tweened(fromTo)).not.toContain(answerInput());
    expect(document.activeElement).toBe(answerInput());
  });

  it("is still running when the first key arrives, and that key finishes it without being prevented", async () => {
    const reachedBubble = vi.fn();
    document.addEventListener("keydown", reachedBubble);
    await renderFirstCard();

    const tween = gsap.getTweensOf(promptCard())[0];
    expect(tween).toBeDefined();
    expect(tween.progress()).toBeLessThan(1);

    const notPrevented = fireEvent.keyDown(answerInput(), { key: "w" });
    expect(notPrevented).toBe(true);
    expect(reachedBubble).toHaveBeenCalled();
    expect(tween.progress()).toBe(1);
    expect(promptCard().style.opacity).toBe("");
    expect(inline(promptCard(), "transform")).toBe("");

    // The key still types: the controlled input takes the change as usual.
    fireEvent.change(answerInput(), { target: { value: "w" } });
    expect(answerInput().value).toBe("w");
    document.removeEventListener("keydown", reachedBubble);
  });

  it("ends the entrance at rest with no inline style left on the card", async () => {
    await renderFirstCard();
    finishTweens();
    expect(promptCard().style.opacity).toBe("");
    expect(inline(promptCard(), "transform")).toBe("");
    expect(document.activeElement).toBe(answerInput());
  });
});

describe("IME safety with motion on (T-06-58)", () => {
  it("ignores Enter while composing and for keyCode 229, then checks the answer on the next Enter", async () => {
    await renderFirstCard();
    fireEvent.compositionStart(answerInput());
    fireEvent.change(answerInput(), { target: { value: "wen" } });

    pressEnter({ isComposing: true });
    pressEnter({ keyCode: 229 });
    expect(screen.queryByRole("group", { name: t("rating.label") })).toBeNull();
    expect(answerInput().value).toBe("wen");

    fireEvent.compositionEnd(answerInput());
    fireEvent.change(answerInput(), { target: { value: "went" } });
    pressEnter();
    expect(await screen.findByRole("group", { name: t("rating.label") })).toBeTruthy();
  });

  it("types a Chinese answer through composition without the card moving the input", async () => {
    fetchNextMock.mockResolvedValueOnce(nextBody(studyCard({ word: "去", lemma: "去", surface: "去了", example: "他去了学校。" })));
    renderWithMotion("zh", "vi");
    await screen.findByLabelText(t("answer.label"));
    await flush();
    const input = answerInput();

    fireEvent.compositionStart(input);
    fireEvent.keyDown(input, { key: "Process", keyCode: 229, isComposing: true });
    fireEvent.change(input, { target: { value: "qu" } });
    pressEnter({ isComposing: true });
    expect(screen.queryByRole("group", { name: t("rating.label") })).toBeNull();
    fireEvent.compositionEnd(input);
    fireEvent.change(input, { target: { value: "去了" } });
    expect(answerInput()).toBe(input);
    expect(document.activeElement).toBe(input);
    pressEnter();
    expect(await screen.findByRole("group", { name: t("rating.label") })).toBeTruthy();
  });
});

describe("S2: the answer block flips down and focus still moves to the suggested rating", () => {
  it("tweens only the study-reveal wrapper from rotationX -60 and leaves the card and the cloze still", async () => {
    const fromTo = vi.spyOn(gsap, "fromTo");
    await revealFirstCard();

    const wrapper = revealWrapper();
    const call = callFor(fromTo, wrapper);
    expect(call).toBeDefined();
    expect(call![1]).toMatchObject({
      rotationX: -60,
      transformOrigin: "top",
      transformPerspective: 900,
      opacity: 0.3,
    });
    expect(call![2]).toMatchObject({ duration: 0.35, ease: "power2.out" });

    const card = wrapper.parentElement!;
    const cloze = card.firstElementChild!;
    expect(tweened(fromTo)).not.toContain(card);
    expect(tweened(fromTo)).not.toContain(cloze);
    finishTweens();
    for (const node of [card, cloze, wrapper]) {
      expect(inline(node, "transform"), node.tagName).toBe("");
      expect((node as HTMLElement).style.opacity).toBe("");
    }
  });

  it("moves focus to the suggested rating button while the wrapper is still turning", async () => {
    await revealFirstCard();
    expect(gsap.getTweensOf(revealWrapper())[0]?.progress()).toBeLessThan(1);
    await waitFor(() =>
      expect(document.activeElement).toBe(screen.getByRole("button", { name: ratingName("good", 3) })),
    );
  });

  it("selects ratings with keys 1-4, confirms the focused button, and the next card enters again", async () => {
    const fromTo = vi.spyOn(gsap, "fromTo");
    await revealFirstCard();
    const firstPrompt = tweened(fromTo).find((node) => node.getAttribute("data-motion") === "study-prompt");

    const pressed = () =>
      screen.getAllByRole("button", { name: /\(key [1-4]\)/ }).map((button) => button.getAttribute("aria-pressed"));
    expect(pressed()).toEqual(["false", "false", "true", "false"]);
    for (const [key, expected] of [
      ["1", ["true", "false", "false", "false"]],
      ["2", ["false", "true", "false", "false"]],
      ["4", ["false", "false", "false", "true"]],
      ["3", ["false", "false", "true", "false"]],
    ] as const) {
      fireEvent.keyDown(document.body, { key });
      expect(pressed()).toEqual(expected);
    }
    expect(document.activeElement).toBe(screen.getByRole("button", { name: ratingName("good", 3) }));

    postReviewMock.mockResolvedValueOnce({
      ...nextBody(studyCard({ id: "card-2", word: "eat", lemma: "eat", surface: "ate", meaning: "ăn", example: null })),
      applied: true,
    });
    // Enter on a focused button is a native click.
    fireEvent.click(document.activeElement as HTMLElement);
    await waitFor(() => expect(answerInput()).toBeTruthy());
    await flush();

    expect(document.activeElement).toBe(answerInput());
    const secondPrompt = promptCard();
    expect(secondPrompt).not.toBe(firstPrompt);
    expect(callFor(fromTo, secondPrompt)![1]).toMatchObject({ x: 24, opacity: 0 });
  });
});

const FORBIDDEN_COLOUR = ["color", "backgroundColor", "borderColor", "fill", "stroke"];

function keysDeep(value: unknown, into = new Set<string>()): Set<string> {
  if (Array.isArray(value)) value.forEach((item) => keysDeep(item, into));
  else if (value && typeof value === "object" && Object.getPrototypeOf(value) === Object.prototype) {
    for (const [key, inner] of Object.entries(value)) {
      into.add(key);
      keysDeep(inner, into);
    }
  }
  return into;
}

describe("S3: answer feedback runs on the same reveal insertion", () => {
  const verdictIcon = () => document.querySelector<HTMLElement>('[data-motion="verdict-icon"]')!;
  const sparks = () => Array.from(document.querySelectorAll<HTMLElement>('[data-motion="verdict-spark"]'));

  it("pops the icon and flies eight sparks 20 px outward within 0.6 s for a correct answer", async () => {
    const fromTo = vi.spyOn(gsap, "fromTo");
    await revealFirstCard("went");

    expect(verdictIcon().getAttribute("data-verdict")).toBe("correct");
    const icon = callFor(fromTo, verdictIcon())!;
    expect(icon[1]).toMatchObject({ scale: 0.3 });
    expect(icon[2]).toMatchObject({ duration: 0.3, ease: "back.out(3)" });
    // The wrapper and the icon are tweened by the same insertion.
    expect(callFor(fromTo, revealWrapper())).toBeDefined();

    const flight = fromTo.mock.calls.find(([targets]) => Array.isArray(targets) && targets[0] === sparks()[0])!;
    expect(flight[0]).toEqual(sparks());
    expect(sparks()).toHaveLength(8);
    const to = flight[2] as { x: (index: number, el: Element) => number; y: (index: number, el: Element) => number; duration: number };
    expect(to.duration).toBe(0.6);
    for (const [index, spark] of sparks().entries()) {
      expect(Math.hypot(to.x(index, spark), to.y(index, spark))).toBeCloseTo(20, 5);
    }
    finishTweens();
    for (const spark of sparks()) {
      expect(inline(spark, "transform")).toBe("");
      expect(spark.style.opacity).toBe("");
    }
  });

  it("pops the icon only for a near answer", async () => {
    const fromTo = vi.spyOn(gsap, "fromTo");
    await revealFirstCard("wnet");

    expect(verdictIcon().getAttribute("data-verdict")).toBe("near");
    expect(callFor(fromTo, verdictIcon())![1]).toMatchObject({ scale: 0.3 });
    expect(tweened(fromTo).filter((node) => sparks().includes(node as HTMLElement))).toEqual([]);
  });

  it.each([
    ["wrong", "zzzzzz"],
    ["skipped", ""],
  ])("gives a %s answer one gentle wobble (-10, 8, 0 in 0.4 s) and no spark", async (verdict, typed) => {
    const fromTo = vi.spyOn(gsap, "fromTo");
    const to = vi.spyOn(gsap, "to");
    await revealFirstCard(typed);

    expect(verdictIcon().getAttribute("data-verdict")).toBe(verdict);
    expect(callFor(fromTo, verdictIcon())).toBeUndefined();
    const vars = callFor(to, verdictIcon())![1] as { keyframes: Array<{ rotation: number; duration: number }> };
    expect(vars.keyframes.map((frame) => frame.rotation)).toEqual([-10, 8, 0]);
    expect(vars.keyframes.reduce((sum, frame) => sum + frame.duration, 0)).toBeCloseTo(0.4, 5);
    expect(tweened(fromTo).filter((node) => sparks().includes(node as HTMLElement))).toEqual([]);
    finishTweens();
    expect(inline(verdictIcon(), "transform")).toBe("");
  });

  it.each([
    ["correct", "went"],
    ["near", "wnet"],
    ["wrong", "zzzzzz"],
    ["skipped", ""],
  ])("never shakes the card, changes a colour or moves the heading text for a %s answer", async (_verdict, typed) => {
    const fromTo = vi.spyOn(gsap, "fromTo");
    const to = vi.spyOn(gsap, "to");
    await revealFirstCard(typed);

    const card = revealWrapper().parentElement!;
    const heading = verdictIcon().closest("p")!;
    for (const node of [card, heading, revealWrapper().firstElementChild!.firstElementChild!]) {
      expect(tweened(fromTo)).not.toContain(node);
      expect(tweened(to)).not.toContain(node);
    }
    for (const [, ...vars] of [...fromTo.mock.calls, ...to.mock.calls]) {
      for (const key of FORBIDDEN_COLOUR) expect(keysDeep(vars).has(key), key).toBe(false);
    }
  });
});

describe("S4: the finished session celebrates once", () => {
  async function finishSession() {
    await revealFirstCard("went");
    postReviewMock.mockResolvedValueOnce({ ...nextBody(null), applied: true });
    fireEvent.click(screen.getByRole("button", { name: ratingName("good", 3) }));
    return screen.findByRole("heading", { name: t("summary.title") });
  }

  it("enters the stat tiles, bounces the mascot and plays the confetti, never the wrapper or the focused h2", async () => {
    const fromTo = vi.spyOn(gsap, "fromTo");
    const to = vi.spyOn(gsap, "to");
    const heading = await finishSession();
    await flush();

    const summary = document.querySelector<HTMLElement>('[data-motion="study-summary"]')!;
    const tiles = Array.from(summary.querySelectorAll('[data-motion="stat-tile"]'));
    expect(tiles).toHaveLength(2);
    const tileCall = callFor(fromTo, tiles[0])!;
    expect(tileCall[0]).toEqual(tiles);
    expect(tileCall[1]).toMatchObject({ y: 16, opacity: 0 });
    expect(tileCall[2]).toMatchObject({ duration: 0.3, stagger: 0.1 });

    const mascot = summary.querySelector('[data-motion="summary-mascot"]')!;
    const bounce = callFor(to, mascot)![1] as { keyframes: Array<{ y: number; duration: number }> };
    expect(bounce.keyframes.map((frame) => frame.y)).toEqual([-14, 0]);
    expect(bounce.keyframes.reduce((sum, frame) => sum + frame.duration, 0)).toBeCloseTo(0.45, 5);

    const pieces = Array.from(summary.querySelectorAll("[data-confetti-piece]"));
    expect(pieces).toHaveLength(12);
    const confetti = callFor(fromTo, pieces[0])!;
    expect(confetti[0]).toEqual(pieces);
    expect(confetti[2]).toMatchObject({ duration: 1.2, opacity: 0 });

    for (const node of [summary, heading]) {
      expect(tweened(fromTo)).not.toContain(node);
      expect(tweened(to)).not.toContain(node);
      expect(node.getAttribute("style")).toBeNull();
    }
    expect(document.activeElement).toBe(heading);

    // Numbers never count up: they read the summary values before, during and after the motion.
    const numbers = () => tiles.map((tile) => tile.querySelectorAll("p")[1].textContent);
    expect(numbers()).toEqual(["3", "67%"]);
    finishTweens();
    expect(numbers()).toEqual(["3", "67%"]);
    for (const node of [...tiles, ...pieces]) {
      expect(inline(node, "transform")).toBe("");
      expect((node as HTMLElement).style.opacity).toBe("");
    }
    expect(document.activeElement).toBe(heading);

    // Played once: nothing new starts afterwards.
    const calls = fromTo.mock.calls.length + to.mock.calls.length;
    await flush();
    expect(fromTo.mock.calls.length + to.mock.calls.length).toBe(calls);
  });

  it("plays the happy expression once on the cheer mascot: cheeks, body and a no-flash grin, all ending at rest (M10)", async () => {
    const fromTo = vi.spyOn(gsap, "fromTo");
    await finishSession();
    await flush();

    const summary = document.querySelector<HTMLElement>('[data-motion="study-summary"]')!;
    const part = (name: string) => summary.querySelector(`[data-mascot-part="${name}"]`)!;
    const onPart = (name: string) => fromTo.mock.calls.filter(([targets]) => (Array.isArray(targets) ? targets : [targets]).includes(part(name)));

    // The confetti still plays in full next to the four happy parts (the engine caps simultaneous tweens).
    const pieces = Array.from(summary.querySelectorAll("[data-confetti-piece]"));
    expect(pieces).toHaveLength(12);
    expect(callFor(fromTo, pieces[0]!)).toBeDefined();

    for (const name of ["cheek-l", "cheek-r", "body", "mouth-grin"]) {
      const calls = onPart(name);
      expect(calls, name).toHaveLength(1);
      const [, from, to] = calls[0]! as unknown as [unknown, Record<string, unknown>, { keyframes: Array<Record<string, unknown>>; repeat?: number; duration: number }];
      expect(to.repeat ?? 0, name).toBe(0);
      expect(to.duration, name).toBeCloseTo(0.6, 5);
      expect(to.keyframes.reduce((sum, frame) => sum + Number(frame.duration), 0), name).toBeCloseTo(0.6, 5);
      // Out and back: the last frame returns to rest and clears what it set.
      expect(typeof to.keyframes[to.keyframes.length - 1]!.clearProps, name).toBe("string");
      if (name === "mouth-grin") {
        // The cheer mouth is already a grin: it pops instead of fading out and back in (no mouth flash).
        expect(keysDeep([from, to]).has("opacity")).toBe(false);
        expect(from).toMatchObject({ scale: 1 });
      }
    }
    // Nothing else of the mascot moves (the wrapper bounce and the eyes are other recipes' business).
    for (const name of ["eye-l", "eye-r", "pupil-l", "pupil-r", "brow-l", "brow-r", "mouth-smile", "mouth-open"]) {
      expect(onPart(name), name).toHaveLength(0);
    }

    finishTweens();
    for (const name of ["cheek-l", "cheek-r", "body", "mouth-grin"]) {
      const node = part(name) as HTMLElement;
      expect(node.style.getPropertyValue("opacity"), name).toBe("");
      expect(node.style.getPropertyValue("transform"), name).toBe("");
      expect(node.getAttribute("style") ?? "", name).toBe("");
    }
    expect(part("body").getAttribute("transform")).toBeNull();
    expect(document.activeElement).toBe(screen.getByRole("heading", { name: t("summary.title") }));
  });
});

describe("reduced motion", () => {
  it("creates no tween while typing, checking, rating and reaching the next card behave the same", async () => {
    setReducedMotion(true);
    const fromTo = vi.spyOn(gsap, "fromTo");
    const to = vi.spyOn(gsap, "to");
    await renderFirstCard();
    expect(document.activeElement).toBe(answerInput());

    pressEnter({ isComposing: true });
    expect(screen.queryByRole("group", { name: t("rating.label") })).toBeNull();
    fireEvent.change(answerInput(), { target: { value: "went" } });
    pressEnter();
    await screen.findByRole("group", { name: t("rating.label") });
    await waitFor(() =>
      expect(document.activeElement).toBe(screen.getByRole("button", { name: ratingName("good", 3) })),
    );
    fireEvent.keyDown(document.body, { key: "2" });
    expect(screen.getByRole("button", { name: ratingName("hard", 2) }).getAttribute("aria-pressed")).toBe("true");

    postReviewMock.mockResolvedValueOnce({
      ...nextBody(studyCard({ id: "card-2", word: "eat", lemma: "eat", surface: "ate", meaning: "ăn", example: null })),
      applied: true,
    });
    fireEvent.click(screen.getByRole("button", { name: ratingName("hard", 2) }));
    await waitFor(() => expect(answerInput()).toBeTruthy());
    await waitFor(() => expect(document.activeElement).toBe(answerInput()));

    expect(fromTo).not.toHaveBeenCalled();
    expect(to).not.toHaveBeenCalled();
    expect(promptCard().getAttribute("style")).toBeNull();
  });
});

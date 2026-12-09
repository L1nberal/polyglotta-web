// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { ReactElement } from "react";
import { NextIntlClientProvider, createTranslator } from "next-intl";
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { loadCatalog } from "./helpers";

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
import type { StudyCard } from "@/features/study/types";

const fetchNextMock = fetchNextCard as unknown as ReturnType<typeof vi.fn>;
const postReviewMock = postReview as unknown as ReturnType<typeof vi.fn>;

type Translate = (key: string, values?: Record<string, string | number>) => string;

const t = createTranslator({
  locale: "en",
  messages: loadCatalog("en"),
  namespace: "study",
}) as unknown as Translate;

type Language = "vi" | "en" | "zh";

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

const COUNTS = { new: 2, learning: 0, review: 1 };

function wrap(element: ReactElement) {
  return (
    <NextIntlClientProvider locale="en" messages={loadCatalog("en")} timeZone="UTC">
      {element}
    </NextIntlClientProvider>
  );
}

async function renderCard(
  card: StudyCard = studyCard(),
  targetLanguage: Language = "en",
  nativeLanguage: Language = "vi",
) {
  fetchNextMock.mockResolvedValueOnce({ ok: true, card, counts: COUNTS });
  const view = render(
    wrap(
      <StudySession
        collectionId="col-1"
        displayName="Travel"
        locale="en"
        targetLanguage={targetLanguage}
        nativeLanguage={nativeLanguage}
      />,
    ),
  );
  await screen.findByLabelText(t("answer.label"));

  return view;
}

function input() {
  return screen.getByLabelText(t("answer.label")) as HTMLInputElement;
}

function reveal(typed = "") {
  fireEvent.change(input(), { target: { value: typed } });
  fireEvent.keyDown(input(), { key: "Enter" });
}

function rating(key: "again" | "hard" | "good" | "easy", number: number) {
  return screen.getByRole("button", {
    name: t("rating.buttonLabel", { rating: t(`rating.${key}`), key: number }),
  });
}

function pressed() {
  return screen
    .getAllByRole("button", { name: /\(key [1-4]\)/ })
    .map((button) => button.getAttribute("aria-pressed"));
}

beforeEach(() => {
  fetchNextMock.mockReset();
  postReviewMock.mockReset();
});

afterEach(() => {
  cleanup();
  document.body.innerHTML = "";
});

describe("reveal: answer comparison (D-06)", () => {
  it("marks the changed characters in both rows and reads the differences out", async () => {
    const { container } = await renderCard();
    reveal("wnet");

    const yours = screen.getByRole("img", { name: "wnet" });
    const correct = screen.getByRole("img", { name: "went" });

    expect([...yours.querySelectorAll("span.line-through")].map((s) => s.textContent)).toEqual([
      "n",
      "e",
    ]);
    expect(yours.querySelector("span.line-through")?.className).toContain("text-destructive");
    expect([...correct.querySelectorAll("span.underline")].map((s) => s.textContent)).toEqual([
      "e",
      "n",
    ]);
    expect(correct.querySelector("span.underline")?.className).toContain("font-semibold");
    expect(yours.querySelector("span:not(.line-through)")?.getAttribute("aria-hidden")).toBe("true");
    expect(yours.getAttribute("lang")).toBe("en");
    expect(screen.getByText(t("reveal.yours"))).toBeTruthy();
    expect(screen.getByText(t("reveal.correct"))).toBeTruthy();

    const summary = container.querySelector(".sr-only");

    expect(summary?.textContent).toBe(
      t("reveal.diff.summary", {
        count: 2,
        details: [
          t("reveal.diff.substitute", { typed: "n", expected: "e" }),
          t("reveal.diff.substitute", { typed: "e", expected: "n" }),
        ].join("; "),
      }),
    );
    expect(summary?.id).toBeTruthy();
    expect(summary?.parentElement?.getAttribute("aria-describedby")).toBe(summary?.id);
  });

  it("reports a missing character", async () => {
    const { container } = await renderCard();
    reveal("wen");

    expect(container.querySelector(".sr-only")?.textContent).toBe(
      t("reveal.diff.summary", {
        count: 1,
        details: t("reveal.diff.missing", { typed: "", expected: "t" }),
      }),
    );
    expect(screen.getByRole("img", { name: "went" }).querySelectorAll("span.underline")).toHaveLength(1);
  });

  it("reports an extra character", async () => {
    const { container } = await renderCard();
    reveal("wentt");

    expect(container.querySelector(".sr-only")?.textContent).toBe(
      t("reveal.diff.summary", {
        count: 1,
        details: t("reveal.diff.extra", { typed: "t", expected: "" }),
      }),
    );
    expect(screen.getByRole("img", { name: "wentt" }).querySelectorAll("span.line-through")).toHaveLength(1);
  });

  it("marks an accent difference on the changed base character", async () => {
    await renderCard(
      studyCard({ word: "học", lemma: "học", surface: "học", example: "Em học bài." }),
      "vi",
      "en",
    );
    reveal("hoc");

    expect(screen.getByText(t("verdict.nearAccents"))).toBeTruthy();
    expect([...screen.getByRole("img", { name: "hoc" }).querySelectorAll("span.line-through")].map((s) => s.textContent)).toEqual(["o"]);
    expect([...screen.getByRole("img", { name: "học" }).querySelectorAll("span.underline")].map((s) => s.textContent)).toEqual(["ọ"]);
  });

  it("marks nothing and adds no sentence when only the case differs", async () => {
    const { container } = await renderCard();
    reveal("Went");

    expect(screen.getByRole("img", { name: "Went" }).querySelectorAll(".line-through")).toHaveLength(0);
    expect(screen.getByRole("img", { name: "went" }).querySelectorAll(".underline")).toHaveLength(0);
    expect(container.querySelector(".sr-only")).toBeNull();
  });

  it("shows only the correct row and the No answer verdict for an empty answer", async () => {
    await renderCard();
    reveal("   ");

    expect(screen.getByText(t("verdict.skipped"))).toBeTruthy();
    expect(screen.queryByText(t("reveal.yours"))).toBeNull();
    expect(screen.getByText(t("reveal.correct"))).toBeTruthy();
    expect(screen.getByRole("img", { name: "went" }).querySelectorAll(".underline")).toHaveLength(0);
  });

  it("lists the other accepted forms when the learner typed the lemma", async () => {
    await renderCard();
    reveal("go");

    expect(screen.getByText(t("verdict.correct"))).toBeTruthy();
    expect(screen.getByText(t("reveal.alsoAccepted", { forms: "went" }))).toBeTruthy();
  });

  it("does not list the form the learner typed", async () => {
    await renderCard();
    reveal("went");

    expect(screen.getByText(t("reveal.alsoAccepted", { forms: "go" }))).toBeTruthy();
    expect(screen.queryByText(t("reveal.alsoAccepted", { forms: "went" }))).toBeNull();
  });

  it("renders typed and stored text as plain text, never as HTML", async () => {
    await renderCard(studyCard({ word: "<img src=x>", lemma: "<img src=x>", surface: null, example: null }));
    reveal("<b>x</b>");

    expect(document.querySelector("b")).toBeNull();
    expect(document.querySelector("img")).toBeNull();
    expect(screen.getByRole("img", { name: "<b>x</b>" })).toBeTruthy();
  });

  it("wraps long rows inside the card (320px) and keeps the full text", async () => {
    const long = "a".repeat(100);
    await renderCard(studyCard({ word: long, lemma: long, surface: long, example: `Say ${long} now.` }));
    reveal("b".repeat(100));

    const row = screen.getByRole("img", { name: long });

    expect(row.className).toContain("min-w-0");
    expect(row.className).toContain("break-words");
    expect(screen.getByRole("img", { name: "b".repeat(100) }).className).toContain("break-words");
  });

  it("compares Chinese by character without spaces", async () => {
    await renderCard(
      studyCard({ word: "发展", lemma: "发展", surface: "发展", example: "经济发展很快。" }),
      "zh",
      "en",
    );
    reveal("发 达");

    expect(screen.getByText(t("verdict.wrong"))).toBeTruthy();
    expect(screen.getByRole("img", { name: "发达" }).getAttribute("lang")).toBe("zh");
    expect(screen.getByRole("img", { name: "发展" })).toBeTruthy();
  });
});

describe("reveal: rating selection and keyboard flow (D-09, D-11)", () => {
  it("moves focus to the pre-selected button after the reveal renders", async () => {
    await renderCard();
    reveal("wnet");

    await waitFor(() => expect(document.activeElement).toBe(rating("hard", 2)));
  });

  it("shows the hint note and Hard for a correct answer given after the hint", async () => {
    await renderCard();
    fireEvent.click(screen.getByRole("button", { name: t("hint.button") }));
    reveal("went");

    expect(pressed()).toEqual(["false", "true", "false", "false"]);
    expect(screen.getByText(t("rating.hintNote"))).toBeTruthy();
    expect(screen.getByText(t("rating.keys"))).toBeTruthy();
  });

  it("shows no hint note without a hint, or when the answer was wrong", async () => {
    await renderCard();
    reveal("went");
    expect(screen.queryByText(t("rating.hintNote"))).toBeNull();
    cleanup();

    await renderCard();
    fireEvent.click(screen.getByRole("button", { name: t("hint.button") }));
    reveal("wxyz");

    expect(screen.queryByText(t("rating.hintNote"))).toBeNull();
    expect(pressed()).toEqual(["true", "false", "false", "false"]);
  });

  it("keys 1-4 only select and focus: 4 selects Easy without saving, a click on it posts 4", async () => {
    await renderCard();
    reveal("went");
    await waitFor(() => expect(document.activeElement).toBe(rating("good", 3)));

    fireEvent.keyDown(document, { key: "4" });

    expect(pressed()).toEqual(["false", "false", "false", "true"]);
    expect(document.activeElement).toBe(rating("easy", 4));
    expect(postReviewMock).not.toHaveBeenCalled();

    postReviewMock.mockReturnValueOnce(new Promise(() => {}));
    fireEvent.click(document.activeElement as HTMLElement);

    expect(postReviewMock).toHaveBeenCalledTimes(1);
    expect(postReviewMock.mock.calls[0]![1]).toMatchObject({ rating: 4 });
  });

  it("a tap on a rating confirms that rating at once, not the suggestion", async () => {
    await renderCard();
    reveal("went");
    postReviewMock.mockReturnValueOnce(new Promise(() => {}));

    fireEvent.click(rating("again", 1));

    expect(postReviewMock.mock.calls[0]![1]).toMatchObject({ rating: 1 });
  });

  it.each([
    ["isComposing", { isComposing: true }],
    ["keyCode 229", { keyCode: 229 }],
    ["key repeat", { repeat: true }],
    ["ctrlKey", { ctrlKey: true }],
    ["metaKey", { metaKey: true }],
    ["altKey", { altKey: true }],
  ])("ignores digit key 2 with %s", async (_name, init) => {
    await renderCard();
    reveal("went");

    fireEvent.keyDown(document, { key: "2", ...init });

    expect(pressed()).toEqual(["false", "false", "true", "false"]);
    expect(postReviewMock).not.toHaveBeenCalled();
  });

  it("ignores digits typed into a text field or inside an open dialog", async () => {
    await renderCard();
    reveal("went");

    const field = document.createElement("input");
    const dialog = document.createElement("div");
    const inner = document.createElement("button");

    dialog.setAttribute("role", "dialog");
    dialog.appendChild(inner);
    document.body.append(field, dialog);

    fireEvent.keyDown(field, { key: "1" });
    fireEvent.keyDown(inner, { key: "1" });

    expect(pressed()).toEqual(["false", "false", "true", "false"]);
  });

  it("has no digit shortcut while the prompt is shown: digits are text", async () => {
    await renderCard();

    fireEvent.keyDown(input(), { key: "1" });
    fireEvent.change(input(), { target: { value: "1" } });
    fireEvent.keyDown(document, { key: "3" });

    expect(input().value).toBe("1");
    expect(screen.queryByRole("group", { name: t("rating.label") })).toBeNull();
    expect(postReviewMock).not.toHaveBeenCalled();
  });

  it("the Enter that submits the answer never confirms a rating", async () => {
    await renderCard();
    fireEvent.change(input(), { target: { value: "went" } });
    fireEvent.keyDown(input(), { key: "Enter" });

    expect(postReviewMock).not.toHaveBeenCalled();

    // The same Enter, still held, now lands on the focused rating button: it is blocked.
    await waitFor(() => expect(document.activeElement).toBe(rating("good", 3)));
    const notPrevented = fireEvent.keyDown(document.activeElement as HTMLElement, {
      key: "Enter",
      repeat: true,
    });

    expect(notPrevented).toBe(false);
    expect(postReviewMock).not.toHaveBeenCalled();
  });

  it("removes the keyboard listener while the rating is being saved", async () => {
    await renderCard();
    reveal("went");
    postReviewMock.mockReturnValueOnce(new Promise(() => {}));
    fireEvent.click(rating("good", 3));

    const good = rating("good", 3);

    expect(good.getAttribute("aria-disabled")).toBe("true");
    fireEvent.keyDown(document, { key: "4" });
    fireEvent.click(rating("easy", 4));

    expect(pressed()).toEqual(["false", "false", "true", "false"]);
    expect(postReviewMock).toHaveBeenCalledTimes(1);
  });

  it("starts the next card with the input focused and no leftover rating shortcuts", async () => {
    await renderCard();
    reveal("went");
    postReviewMock.mockResolvedValueOnce({
      ok: true,
      card: studyCard({ id: "card-2", word: "eat", lemma: "eat", surface: "ate", example: "He ate rice." }),
      counts: COUNTS,
      applied: true,
    });
    fireEvent.click(rating("good", 3));

    await screen.findByLabelText(t("answer.label"));
    await waitFor(() => expect(document.activeElement).toBe(input()));
    await act(async () => {
      fireEvent.keyDown(document, { key: "2" });
    });

    expect(screen.queryByRole("group", { name: t("rating.label") })).toBeNull();
    expect(postReviewMock).toHaveBeenCalledTimes(1);
  });
});

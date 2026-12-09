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
import type { StudyCard, StudyCounts } from "@/features/study/types";

const fetchNextMock = fetchNextCard as unknown as ReturnType<typeof vi.fn>;
const postReviewMock = postReview as unknown as ReturnType<typeof vi.fn>;

type Translate = (key: string, values?: Record<string, string | number>) => string;

function translator(namespace: string): Translate {
  return createTranslator({
    locale: "en",
    messages: loadCatalog("en"),
    namespace,
  }) as unknown as Translate;
}

const t = translator("study");
const analysisT = translator("analysis");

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

function deferred<T>() {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>((done) => {
    resolve = done;
  });

  return { promise, resolve };
}

function wrap(element: ReactElement) {
  return (
    <NextIntlClientProvider locale="en" messages={loadCatalog("en")} timeZone="UTC">
      {element}
    </NextIntlClientProvider>
  );
}

type Language = "vi" | "en" | "zh";

function renderSession(
  targetLanguage: Language = "en",
  nativeLanguage: Language = "vi",
  wordLevels?: boolean,
) {
  return render(
    wrap(
      <StudySession
        collectionId="col-1"
        displayName="Travel"
        locale="en"
        targetLanguage={targetLanguage}
        nativeLanguage={nativeLanguage}
        wordLevels={wordLevels}
      />,
    ),
  );
}

function answerInput() {
  return screen.getByLabelText(t("answer.label")) as HTMLInputElement;
}

function ratingName(key: "again" | "hard" | "good" | "easy", number: number) {
  return t("rating.buttonLabel", { rating: t(`rating.${key}`), key: number });
}

async function renderFirstCard(
  card: StudyCard = studyCard(),
  targetLanguage: Language = "en",
  nativeLanguage: Language = "vi",
  wordLevels?: boolean,
) {
  fetchNextMock.mockResolvedValueOnce(nextBody(card));
  const view = renderSession(targetLanguage, nativeLanguage, wordLevels);
  await screen.findByLabelText(t("answer.label"));

  return view;
}

function pressEnter(init: Record<string, unknown> = {}) {
  fireEvent.keyDown(answerInput(), { key: "Enter", ...init });
}

beforeEach(() => {
  fetchNextMock.mockReset();
  postReviewMock.mockReset();
});

afterEach(() => {
  cleanup();
});

describe("study session: loading and first card (STUDY-01)", () => {
  it("shows three pulse bars and the loading text, then the prompt", async () => {
    const pending = deferred<ReturnType<typeof nextBody>>();
    fetchNextMock.mockReturnValueOnce(pending.promise);

    const { container } = renderSession();

    expect(screen.getByRole("status").textContent).toBe(t("loading"));
    expect(container.querySelectorAll(".animate-pulse")).toHaveLength(3);

    await act(async () => {
      pending.resolve(nextBody(studyCard()));
    });

    expect(screen.getByRole("heading", { level: 1 }).textContent).toBe(
      t("heading", { name: "Travel" }),
    );
    expect(screen.getByText("đi")).toBeTruthy();
    expect(screen.getByText(analysisT("posName.verb"))).toBeTruthy();
    expect(screen.getByRole("img", { name: t("blank.letters", { count: 4 }) })).toBeTruthy();
    expect(container.querySelectorAll(".animate-pulse")).toHaveLength(0);
  });

  it("fetches the next card once, with the collection id and the browser time zone (D-14)", async () => {
    await renderFirstCard();

    expect(fetchNextMock).toHaveBeenCalledTimes(1);
    expect(fetchNextMock).toHaveBeenCalledWith("col-1", "Asia/Ho_Chi_Minh");
  });

  it("renders an empty queue as the summary heading with the way back", async () => {
    fetchNextMock.mockResolvedValueOnce(nextBody(null));
    renderSession();

    const heading = await screen.findByRole("heading", { level: 2 });

    expect(heading.textContent).toBe(t("summary.title"));
    await waitFor(() => expect(document.activeElement).toBe(heading));
    // The back link above the card and the filled link in the done block both lead to the collection.
    const links = screen.getAllByRole("link", { name: t("back") });

    expect(links).toHaveLength(2);
    expect(links.map((link) => link.getAttribute("href"))).toEqual([
      "/en/collections/col-1",
      "/en/collections/col-1",
    ]);
  });

  it("shows only catalog copy with Try again when the first fetch fails (no server text)", async () => {
    fetchNextMock.mockResolvedValueOnce({ ok: false, code: "NETWORK_ERROR" });
    renderSession();

    const alert = await screen.findByRole("alert");

    expect(alert.textContent).toBe(`${t("errors.network")}${t("retry")}`);
  });
});

describe("study session: reveal (STUDY-02, D-10, D-11)", () => {
  it("reveals the headword and four rating buttons on Enter after typing", async () => {
    await renderFirstCard();

    expect(screen.queryByText("go")).toBeNull();

    fireEvent.change(answerInput(), { target: { value: "went" } });
    pressEnter();

    expect(screen.getByText("go")).toBeTruthy();
    expect(screen.getAllByRole("button", { name: /\(key [1-4]\)/ })).toHaveLength(4);
    expect(screen.getByRole("button", { name: ratingName("good", 3) })).toBeTruthy();
    expect(screen.queryByLabelText(t("answer.label"))).toBeNull();
  });

  it("fills the blank with the matched text once revealed", async () => {
    await renderFirstCard();
    pressEnter();

    expect(screen.queryByRole("img", { name: t("blank.letters", { count: 4 }) })).toBeNull();
    expect(screen.getByText("went").className).toContain("font-semibold");
  });

  it("reveals from the Check answer button too", async () => {
    await renderFirstCard();
    fireEvent.click(screen.getByRole("button", { name: t("check") }));

    expect(screen.getByRole("group", { name: t("rating.label") })).toBeTruthy();
  });

  it("ignores Enter with keyCode 229 (IME candidate selection)", async () => {
    await renderFirstCard();
    pressEnter({ keyCode: 229 });

    expect(screen.queryByRole("group", { name: t("rating.label") })).toBeNull();
    expect(answerInput()).toBeTruthy();
  });

  it("ignores Enter while composing (isComposing)", async () => {
    await renderFirstCard();
    pressEnter({ isComposing: true });

    expect(screen.queryByRole("group", { name: t("rating.label") })).toBeNull();
  });

  it("ignores a repeated Enter", async () => {
    await renderFirstCard();
    pressEnter({ repeat: true });

    expect(screen.queryByRole("group", { name: t("rating.label") })).toBeNull();
  });

  it("accepts an empty answer (D-10)", async () => {
    await renderFirstCard();
    expect(answerInput().value).toBe("");
    pressEnter();

    expect(screen.getByRole("group", { name: t("rating.label") })).toBeTruthy();
  });

  it("renders a CEFR badge only when the card has a level", async () => {
    const { unmount } = await renderFirstCard(studyCard({ cefr: null }));
    pressEnter();

    expect(screen.queryByRole("img", { name: /^Level /i })).toBeNull();
    unmount();

    await renderFirstCard(studyCard({ cefr: "B1" }));
    pressEnter();

    expect(screen.getByRole("img", { name: analysisT("cefrLabel", { level: "B1" }) })).toBeTruthy();
  });

  it("reveals an HSK level as 'HSK 7–9' named Level HSK 7–9 (G-05-4)", async () => {
    await renderFirstCard(studyCard({ cefr: "hsk7-9" }));
    pressEnter();

    const badge = screen.getByRole("img", { name: "Level HSK 7–9" });
    expect(badge.textContent).toBe("HSK 7–9");
    expect(screen.queryByRole("img", { name: /hsk7-9/ })).toBeNull();
  });

  it("reveals hsk1 as 'HSK 1' named Level HSK 1 (G-05-4)", async () => {
    await renderFirstCard(studyCard({ cefr: "hsk1" }));
    pressEnter();

    const badge = screen.getByRole("img", { name: "Level HSK 1" });
    expect(badge.textContent).toBe("HSK 1");
  });

  it("shows no level badge on the reveal when the server's word-level switch is off (G-05-12)", async () => {
    await renderFirstCard(studyCard({ cefr: "B1" }), "en", "vi", false);
    pressEnter();

    expect(screen.queryByRole("img", { name: /^Level /i })).toBeNull();
    expect(screen.getAllByText("go").length).toBeGreaterThan(0);
    expect(screen.getAllByText(analysisT("posName.verb")).length).toBeGreaterThan(0);
    expect(screen.getAllByText("đi").length).toBeGreaterThan(0);
  });

  it("shows the Level B1 badge on the reveal when the switch is on or the prop is omitted (G-05-12)", async () => {
    const { unmount } = await renderFirstCard(studyCard({ cefr: "B1" }), "en", "vi", true);
    pressEnter();

    expect(screen.getByRole("img", { name: "Level B1" })).toBeTruthy();
    unmount();

    await renderFirstCard(studyCard({ cefr: "B1" }));
    pressEnter();

    expect(screen.getByRole("img", { name: "Level B1" })).toBeTruthy();
  });

  it("shows the phonetic and the meaning on the reveal, and no example when the cloze shows it", async () => {
    await renderFirstCard(studyCard({ phonetic: "/gəʊ/" }));
    pressEnter();

    expect(screen.getByText("/gəʊ/")).toBeTruthy();
    // The example sentence is only shown on the reveal when the cloze did not show it.
    expect(screen.queryByText("She went to school yesterday.")).toBeNull();
  });
});

describe("study session: grading and pre-selection (STUDY-02, D-06, D-09, D-10)", () => {
  function pressedRatings() {
    return screen
      .getAllByRole("button", { name: /\(key [1-4]\)/ })
      .map((button) => button.getAttribute("aria-pressed"));
  }

  it("shows 'Almost correct' with the typo line and Hard pre-selected for a near miss", async () => {
    await renderFirstCard();
    fireEvent.change(answerInput(), { target: { value: "wnet" } });
    pressEnter();

    expect(screen.getByText(t("verdict.near"))).toBeTruthy();
    expect(screen.getByText(t("verdict.nearTypo"))).toBeTruthy();
    expect(pressedRatings()).toEqual(["false", "true", "false", "false"]);

    const hard = screen.getByRole("button", { name: ratingName("hard", 2) });
    const good = screen.getByRole("button", { name: ratingName("good", 3) });

    // The pre-selected button is the filled default variant, the others are outline.
    expect(hard.className).toContain("bg-primary");
    expect(good.className).not.toContain("bg-primary");
    expect(screen.getByText(t("rating.suggested", { rating: t("rating.hard") }))).toBeTruthy();
    expect(screen.getByRole("status").textContent).toBe(
      t("announce.revealed", { verdict: t("verdict.near"), rating: t("rating.hard") }),
    );
    expect(postReviewMock).not.toHaveBeenCalled();
  });

  it("pre-selects Good for a correct answer and shows the neutral verdict block", async () => {
    await renderFirstCard();
    fireEvent.change(answerInput(), { target: { value: "Went" } });
    pressEnter();

    expect(screen.getByText(t("verdict.correct"))).toBeTruthy();
    expect(pressedRatings()).toEqual(["false", "false", "true", "false"]);
    const block = screen.getByText(t("verdict.correct")).closest("div");

    expect(block?.className).toContain("bg-muted");
    expect(block?.className).not.toContain("destructive");
    expect(postReviewMock).not.toHaveBeenCalled();
  });

  it("pre-selects Again for a wrong answer, reading 'Not quite'", async () => {
    await renderFirstCard();
    fireEvent.change(answerInput(), { target: { value: "wxyz" } });
    pressEnter();

    expect(screen.getByText(t("verdict.wrong"))).toBeTruthy();
    expect(screen.queryByText(/!/)).toBeNull();
    expect(pressedRatings()).toEqual(["true", "false", "false", "false"]);
  });

  it("treats an empty answer as 'No answer' with Again suggested (D-10)", async () => {
    await renderFirstCard();
    pressEnter();

    expect(screen.getByText(t("verdict.skipped"))).toBeTruthy();
    expect(pressedRatings()).toEqual(["true", "false", "false", "false"]);
    expect(screen.getByText(t("rating.suggested", { rating: t("rating.again") }))).toBeTruthy();
  });

  it("uses the accents line when only the diacritics differ (D-06a)", async () => {
    await renderFirstCard(
      studyCard({ word: "học sinh", lemma: "học sinh", surface: "học sinh", example: "Em là học sinh giỏi." }),
      "vi",
      "en",
    );
    fireEvent.change(answerInput(), { target: { value: "hoc sinh" } });
    pressEnter();

    expect(screen.getByText(t("verdict.nearAccents"))).toBeTruthy();
    expect(pressedRatings()).toEqual(["false", "true", "false", "false"]);
  });

  it("caps a correct answer at Hard when the hint was used (D-04)", async () => {
    await renderFirstCard();
    fireEvent.click(screen.getByRole("button", { name: t("hint.button") }));
    fireEvent.change(answerInput(), { target: { value: "went" } });
    pressEnter();

    expect(pressedRatings()).toEqual(["false", "true", "false", "false"]);
  });
});

describe("study session: rating (D-11, D-21)", () => {
  it("saves a tapped rating at once and shows the next card with the input focused", async () => {
    await renderFirstCard();
    pressEnter();

    const saving = deferred<unknown>();
    postReviewMock.mockReturnValueOnce(saving.promise);

    fireEvent.click(screen.getByRole("button", { name: ratingName("good", 3) }));

    expect(postReviewMock).toHaveBeenCalledWith("col-1", {
      cardId: "card-1",
      rating: 3,
      reps: 0,
      timeZone: "Asia/Ho_Chi_Minh",
    });
    expect(screen.getByRole("status").textContent).toBe(t("rating.saving"));
    expect(
      screen.getByRole("button", { name: ratingName("good", 3) }).getAttribute("aria-disabled"),
    ).toBe("true");

    await act(async () => {
      saving.resolve({
        ...nextBody(studyCard({ id: "card-2", word: "eat", lemma: "eat", surface: "ate", meaning: "ăn", example: null })),
        applied: true,
      });
    });

    expect(screen.getByText("ăn")).toBeTruthy();
    expect(screen.getByText(t("meaningOnly"))).toBeTruthy();
    await waitFor(() => expect(document.activeElement).toBe(answerInput()));
    expect(postReviewMock).toHaveBeenCalledTimes(1);
  });

  it("treats applied: false as a success and renders the card it carries", async () => {
    await renderFirstCard();
    pressEnter();
    postReviewMock.mockResolvedValueOnce({
      ...nextBody(studyCard({ id: "card-2", meaning: "ăn", surface: null, word: "eat", lemma: "eat" })),
      applied: false,
    });

    fireEvent.click(screen.getByRole("button", { name: ratingName("again", 1) }));

    expect(await screen.findByText("ăn")).toBeTruthy();
    expect(screen.queryByRole("alert")).toBeNull();
  });

  it("sends a second tap only once while the first is being saved", async () => {
    await renderFirstCard();
    pressEnter();
    postReviewMock.mockReturnValueOnce(new Promise(() => {}));

    const good = screen.getByRole("button", { name: ratingName("good", 3) });
    fireEvent.click(good);
    fireEvent.click(good);
    fireEvent.click(screen.getByRole("button", { name: ratingName("easy", 4) }));

    expect(postReviewMock).toHaveBeenCalledTimes(1);
  });

  it("ends on the summary heading when the answer carries no next card", async () => {
    await renderFirstCard();
    pressEnter();
    postReviewMock.mockResolvedValueOnce({ ...nextBody(null), applied: true });

    fireEvent.click(screen.getByRole("button", { name: ratingName("good", 3) }));

    expect((await screen.findByRole("heading", { level: 2 })).textContent).toBe(
      t("summary.title"),
    );
  });

  it("shows the generic error and that the rating was not saved when saving fails", async () => {
    await renderFirstCard();
    pressEnter();
    postReviewMock.mockResolvedValueOnce({ ok: false, code: "INTERNAL_ERROR" });

    fireEvent.click(screen.getByRole("button", { name: ratingName("good", 3) }));

    expect((await screen.findByRole("alert")).textContent).toBe(
      `${t("errors.generic")}${t("errors.ratingNotSaved")}`,
    );
  });
});

describe("study session: prompt variants (D-01, D-03)", () => {
  it("renders Chinese blanks as w-6 cells named in characters, with the taller line height", async () => {
    const { container } = await renderFirstCard(
      studyCard({ word: "学习", lemma: "学习", surface: "学习", example: "我喜欢学习中文。" }),
      "zh",
      "en",
    );

    const blank = screen.getByRole("img", { name: t("blank.characters", { count: 2 }) });

    expect(blank.querySelectorAll(".w-6")).toHaveLength(2);
    expect(blank.querySelectorAll(".w-4")).toHaveLength(0);
    expect(container.querySelector("p[lang='zh']")?.className).toContain("leading-[1.75]");
  });

  it("names a multi-word Chinese item with its word count and total characters", async () => {
    await renderFirstCard(
      studyCard({ word: "有 意思", lemma: "有 意思", surface: null, example: "这部电影很有 意思。" }),
      "zh",
      "en",
    );

    expect(
      screen.getByRole("img", { name: t("blank.charactersWords", { words: 2, count: 3 }) }),
    ).toBeTruthy();
  });

  it("keeps the two words of a Vietnamese item apart (gap-x-4) and names the total", async () => {
    await renderFirstCard(
      studyCard({
        word: "học sinh",
        lemma: "học sinh",
        surface: "học sinh",
        example: "Em là học sinh giỏi.",
      }),
      "vi",
      "en",
    );

    const blank = screen.getByRole("img", { name: t("blank.lettersWords", { words: 2, count: 7 }) });

    expect(blank.getAttribute("aria-label")).toBe("blank, 2 words, 7 letters in total");
    expect(blank.className).toContain("gap-x-4");
    expect(blank.children).toHaveLength(2);
    expect(blank.children[0]?.children).toHaveLength(3);
    expect(blank.children[1]?.children).toHaveLength(4);
  });

  it("blanks every occurrence of the word, one cell per letter", async () => {
    await renderFirstCard(studyCard({ example: "She went home and went to bed." }));

    expect(screen.getAllByRole("img", { name: t("blank.letters", { count: 4 }) })).toHaveLength(2);
  });

  it("shows the meaning-only line and no sentence when the card has no example", async () => {
    await renderFirstCard(studyCard({ example: null }));

    expect(screen.getByText(t("meaningOnly"))).toBeTruthy();
    expect(screen.queryByRole("img")).toBeNull();
    expect(document.querySelector("p[lang='en']")).toBeNull();
  });

  it("falls back to meaning-only when the example lacks the word", async () => {
    await renderFirstCard(studyCard({ example: "Nothing to see here." }));

    expect(screen.getByText(t("meaningOnly"))).toBeTruthy();
    expect(screen.queryByRole("img")).toBeNull();
  });

  it("shows no POS line when pos is null and no meaning line when meaning is null", async () => {
    await renderFirstCard(studyCard({ pos: null, meaning: null }));

    expect(screen.queryByText(analysisT("posName.verb"))).toBeNull();
    expect(document.querySelector("p[lang='vi']")).toBeNull();
    expect(screen.getByRole("img", { name: t("blank.letters", { count: 4 }) })).toBeTruthy();
  });
});

describe("study session: hint (D-04)", () => {
  it("puts the first letter in the first blank cell, announces it and disables the button", async () => {
    await renderFirstCard();
    const hint = screen.getByRole("button", { name: t("hint.button") });

    hint.focus();
    expect(hint.getAttribute("aria-disabled")).not.toBe("true");
    fireEvent.click(hint);

    const blank = screen.getByRole("img", { name: t("blank.letters", { count: 4 }) });
    const cells = blank.querySelectorAll("span[aria-hidden='true']");

    expect(cells[0]?.textContent).toBe("w");
    expect(cells[0]?.className).toContain("font-semibold");
    expect(cells[1]?.textContent).toBe("");
    expect(screen.getByRole("status").textContent).toBe(t("hint.shown", { letter: "w" }));
    expect(hint.getAttribute("aria-disabled")).toBe("true");
    expect(hint.className).toContain("opacity-50");
    expect(document.activeElement).toBe(hint);
  });

  it("changes nothing when the hint is clicked again", async () => {
    await renderFirstCard();
    const hint = screen.getByRole("button", { name: t("hint.button") });

    fireEvent.click(hint);
    fireEvent.click(hint);

    expect(screen.getByRole("status").textContent).toBe(t("hint.shown", { letter: "w" }));
    const blank = screen.getByRole("img", { name: t("blank.letters", { count: 4 }) });

    expect(blank.querySelectorAll("span[aria-hidden='true']")).toHaveLength(4);
    expect(blank.textContent).toBe("w");
  });

  it("reveals the first character for a Chinese card", async () => {
    await renderFirstCard(
      studyCard({ word: "学习", lemma: "学习", surface: "学习", example: "我喜欢学习中文。" }),
      "zh",
      "en",
    );

    fireEvent.click(screen.getByRole("button", { name: t("hint.button") }));

    const blank = screen.getByRole("img", { name: t("blank.characters", { count: 2 }) });

    expect(blank.querySelector("span[aria-hidden='true']")?.textContent).toBe("学");
    expect(screen.getByRole("status").textContent).toBe(t("hint.shown", { letter: "学" }));
  });

  it("announces the letter for a meaning-only card too", async () => {
    await renderFirstCard(studyCard({ example: null }));

    fireEvent.click(screen.getByRole("button", { name: t("hint.button") }));

    expect(screen.getByRole("status").textContent).toBe(t("hint.shown", { letter: "g" }));
  });

  it("keeps Show hint before Check answer so the filled button is the last Tab stop", async () => {
    await renderFirstCard();
    const buttons = screen.getAllByRole("button");
    const hintIndex = buttons.findIndex((button) => button.textContent === t("hint.button"));
    const checkIndex = buttons.findIndex((button) => button.textContent === t("check"));

    expect(hintIndex).toBeGreaterThanOrEqual(0);
    expect(hintIndex).toBeLessThan(checkIndex);
  });

  it("starts the next card without a hint", async () => {
    await renderFirstCard();
    fireEvent.click(screen.getByRole("button", { name: t("hint.button") }));
    pressEnter();
    postReviewMock.mockResolvedValueOnce({
      ...nextBody(studyCard({ id: "card-2", word: "eat", lemma: "eat", surface: "ate", example: "He ate rice." })),
      applied: true,
    });

    fireEvent.click(screen.getByRole("button", { name: ratingName("hard", 2) }));
    await screen.findByLabelText(t("answer.label"));

    expect(screen.getByRole("button", { name: t("hint.button") }).getAttribute("aria-disabled")).not.toBe("true");
    expect(screen.getByRole("status").textContent).toBe("");
  });
});

describe("study session: counts line", () => {
  it("shows New, Learning and To review and updates after each rating", async () => {
    await renderFirstCard();

    expect(screen.getByText(t("counts", { new: 2, learning: 0, review: 1 }))).toBeTruthy();

    pressEnter();
    postReviewMock.mockResolvedValueOnce({
      ...nextBody(studyCard({ id: "card-2", meaning: "ăn" }), { new: 1, learning: 1, review: 1 }),
      applied: true,
    });
    fireEvent.click(screen.getByRole("button", { name: ratingName("good", 3) }));

    expect(await screen.findByText(t("counts", { new: 1, learning: 1, review: 1 }))).toBeTruthy();
  });

  it("is not a live region", async () => {
    await renderFirstCard();

    const counts = screen.getByText(t("counts", { new: 2, learning: 0, review: 1 }));

    expect(counts.closest("[aria-live]")).toBeNull();
    expect(counts.getAttribute("role")).toBeNull();
  });
});

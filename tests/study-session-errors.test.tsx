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
  browserTimeZone: vi.fn(() => "Asia/Ho_Chi_Minh"),
  fetchNextCard: vi.fn(),
  postReview: vi.fn(),
}));

import { browserTimeZone, fetchNextCard, postReview } from "@/features/study/study-api";
import { StudySession } from "@/features/study/StudySession";
import type { StudyCard, StudyCounts } from "@/features/study/types";

const fetchNextMock = fetchNextCard as unknown as ReturnType<typeof vi.fn>;
const postReviewMock = postReview as unknown as ReturnType<typeof vi.fn>;
const zoneMock = browserTimeZone as unknown as ReturnType<typeof vi.fn>;

type Translate = (key: string, values?: Record<string, string | number>) => string;

function translator(namespace: string): Translate {
  return createTranslator({
    locale: "en",
    messages: loadCatalog("en"),
    namespace,
  }) as unknown as Translate;
}

const t = translator("study");
const collectionsT = translator("collections");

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

function nextBody(card: StudyCard, counts: StudyCounts = COUNTS) {
  return { ok: true, card, counts };
}

const SECOND_CARD = studyCard({
  id: "card-2",
  word: "eat",
  lemma: "eat",
  surface: "ate",
  meaning: "ăn",
  example: null,
});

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

function renderSession() {
  return render(
    wrap(
      <StudySession
        collectionId="col-1"
        displayName="Travel"
        locale="en"
        targetLanguage="en"
        nativeLanguage="vi"
      />,
    ),
  );
}

function ratingButton(key: "again" | "hard" | "good" | "easy", number: number) {
  return screen.getByRole("button", {
    name: t("rating.buttonLabel", { rating: t(`rating.${key}`), key: number }),
  });
}

async function revealFirstCard() {
  fetchNextMock.mockResolvedValueOnce(nextBody(studyCard()));
  renderSession();
  const input = await screen.findByLabelText(t("answer.label"));

  fireEvent.keyDown(input, { key: "Enter" });
}

beforeEach(() => {
  fetchNextMock.mockReset();
  postReviewMock.mockReset();
  zoneMock.mockReset();
  zoneMock.mockReturnValue("Asia/Ho_Chi_Minh");
});

afterEach(() => {
  cleanup();
});

describe("study session errors: failed fetch (UI E2 error)", () => {
  it("shows the network message with a focused Try again that refetches", async () => {
    fetchNextMock.mockResolvedValueOnce({ ok: false, code: "NETWORK_ERROR" });
    renderSession();

    const alert = await screen.findByRole("alert");

    expect(alert.textContent).toContain(t("errors.network"));
    const retry = screen.getByRole("button", { name: t("retry") });

    await waitFor(() => expect(document.activeElement).toBe(retry));

    fetchNextMock.mockResolvedValueOnce(nextBody(studyCard()));
    fireEvent.click(retry);

    expect(await screen.findByLabelText(t("answer.label"))).toBeTruthy();
    expect(screen.queryByRole("alert")).toBeNull();
    expect(fetchNextMock).toHaveBeenCalledTimes(2);
    expect(fetchNextMock).toHaveBeenLastCalledWith("col-1", "Asia/Ho_Chi_Minh");
  });

  it("maps an unknown code to the generic message and never shows server text", async () => {
    fetchNextMock.mockResolvedValueOnce({ ok: false, code: "SOMETHING_ELSE" });
    renderSession();

    const alert = await screen.findByRole("alert");

    expect(alert.textContent).toContain(t("errors.generic"));
    expect(alert.textContent).not.toContain("SOMETHING_ELSE");
  });

  it("shows the time zone message without Try again for STUDY_INVALID_TIME_ZONE", async () => {
    fetchNextMock.mockResolvedValueOnce({ ok: false, code: "STUDY_INVALID_TIME_ZONE" });
    renderSession();

    const alert = await screen.findByRole("alert");

    expect(alert.textContent).toBe(t("errors.timeZone"));
    expect(screen.queryByRole("button", { name: t("retry") })).toBeNull();
  });

  it("shows the time zone message without Try again when the browser reports no zone", async () => {
    zoneMock.mockReturnValue(null);
    renderSession();

    const alert = await screen.findByRole("alert");

    expect(alert.textContent).toBe(t("errors.timeZone"));
    expect(screen.queryByRole("button", { name: t("retry") })).toBeNull();
    expect(fetchNextMock).not.toHaveBeenCalled();
  });
});

describe("study session errors: saving state (UI E6 loading)", () => {
  it("announces saving and keeps the selected button filled with aria-disabled buttons", async () => {
    await revealFirstCard();
    postReviewMock.mockReturnValueOnce(deferred().promise);

    const good = ratingButton("good", 3);

    good.focus();
    fireEvent.click(good);

    expect(screen.getByRole("status").textContent).toBe(t("rating.saving"));
    expect(good.getAttribute("aria-disabled")).toBe("true");
    expect(good.className).toContain("bg-primary");
    expect(ratingButton("again", 1).getAttribute("aria-disabled")).toBe("true");
    expect(document.activeElement).toBe(good);
  });
});

describe("study session errors: failed rating (UI E6 error)", () => {
  it.each(["NETWORK_ERROR", "STUDY_RATE_LIMITED", "INTERNAL_ERROR"])(
    "keeps the reveal and the selection after %s, and retries the same rating",
    async (code) => {
      await revealFirstCard();
      postReviewMock.mockResolvedValueOnce({ ok: false, code });

      fireEvent.click(ratingButton("easy", 4));

      const alert = await screen.findByRole("alert");
      const key =
        code === "NETWORK_ERROR"
          ? "errors.network"
          : code === "STUDY_RATE_LIMITED"
            ? "errors.rateLimited"
            : "errors.generic";

      expect(alert.textContent).toContain(t(key));
      expect(alert.textContent).toContain(t("errors.ratingNotSaved"));
      // The alert sits above the rating group.
      const group = screen.getByRole("group", { name: t("rating.label") });

      expect(
        alert.compareDocumentPosition(group) & Node.DOCUMENT_POSITION_FOLLOWING,
      ).toBeTruthy();

      const easy = ratingButton("easy", 4);

      expect(easy.getAttribute("aria-pressed")).toBe("true");
      expect(easy.getAttribute("aria-disabled")).toBe("false");
      expect(ratingButton("again", 1).getAttribute("aria-disabled")).toBe("false");
      // Focus returns in an effect after the commit that re-enabled the buttons.
      await waitFor(() => expect(document.activeElement).toBe(easy));

      postReviewMock.mockResolvedValueOnce({ ...nextBody(SECOND_CARD), applied: true });
      fireEvent.click(easy);

      expect(await screen.findByText("ăn")).toBeTruthy();
      expect(postReviewMock).toHaveBeenCalledTimes(2);
      expect(postReviewMock.mock.calls[1]).toEqual(postReviewMock.mock.calls[0]);
      expect(postReviewMock.mock.calls[0]?.[1]).toEqual({
        cardId: "card-1",
        rating: 4,
        reps: 0,
        timeZone: "Asia/Ho_Chi_Minh",
      });
      expect(screen.queryByRole("alert")).toBeNull();
    },
  );

  it("clears the rating error as soon as the next rating starts", async () => {
    await revealFirstCard();
    postReviewMock.mockResolvedValueOnce({ ok: false, code: "NETWORK_ERROR" });
    fireEvent.click(ratingButton("good", 3));
    await screen.findByRole("alert");

    postReviewMock.mockReturnValueOnce(deferred().promise);
    fireEvent.click(ratingButton("good", 3));

    expect(screen.queryByRole("alert")).toBeNull();
    expect(screen.getByRole("status").textContent).toBe(t("rating.saving"));
  });
});

describe("study session errors: stale ratings become notices (no dead ends)", () => {
  it("treats applied: false as a notice and renders the card of the response", async () => {
    await revealFirstCard();
    postReviewMock.mockResolvedValueOnce({ ...nextBody(SECOND_CARD), applied: false });

    fireEvent.click(ratingButton("again", 1));

    expect(await screen.findByText("ăn")).toBeTruthy();
    expect(screen.getByRole("status").textContent).toContain(t("notice.alreadyRated"));
    expect(screen.queryByRole("alert")).toBeNull();
    expect(fetchNextMock).toHaveBeenCalledTimes(1);
  });

  it("shows cardGone and refetches for CARD_NOT_FOUND", async () => {
    await revealFirstCard();
    postReviewMock.mockResolvedValueOnce({ ok: false, code: "CARD_NOT_FOUND" });
    fetchNextMock.mockResolvedValueOnce(nextBody(SECOND_CARD));

    fireEvent.click(ratingButton("good", 3));

    expect(await screen.findByText("ăn")).toBeTruthy();
    expect(screen.getByRole("status").textContent).toContain(t("notice.cardGone"));
    expect(screen.queryByRole("alert")).toBeNull();
    expect(fetchNextMock).toHaveBeenCalledTimes(2);
  });

  it.each(["STUDY_CARD_NOT_DUE", "STUDY_NEW_LIMIT_REACHED", "STUDY_REVIEW_LIMIT_REACHED"])(
    "shows refreshed and refetches for %s",
    async (code) => {
      await revealFirstCard();
      postReviewMock.mockResolvedValueOnce({ ok: false, code });
      fetchNextMock.mockResolvedValueOnce(nextBody(SECOND_CARD));

      fireEvent.click(ratingButton("good", 3));

      expect(await screen.findByText("ăn")).toBeTruthy();
      expect(screen.getByRole("status").textContent).toContain(t("notice.refreshed"));
      expect(screen.queryByRole("alert")).toBeNull();
      expect(fetchNextMock).toHaveBeenCalledTimes(2);
    },
  );

  it("keeps the notice until the next rating starts, then clears it", async () => {
    await revealFirstCard();
    postReviewMock.mockResolvedValueOnce({ ok: false, code: "CARD_NOT_FOUND" });
    fetchNextMock.mockResolvedValueOnce(nextBody(SECOND_CARD));
    fireEvent.click(ratingButton("good", 3));

    const input = await screen.findByLabelText(t("answer.label"));

    expect(screen.getByRole("status").textContent).toContain(t("notice.cardGone"));

    fireEvent.keyDown(input, { key: "Enter" });

    expect(screen.getByRole("status").textContent).toContain(t("notice.cardGone"));

    postReviewMock.mockReturnValueOnce(deferred().promise);
    fireEvent.click(ratingButton("good", 3));

    expect(screen.getByRole("status").textContent).toBe(t("rating.saving"));
  });

  it("lands on the error block with Try again when the refetch after a notice fails", async () => {
    await revealFirstCard();
    postReviewMock.mockResolvedValueOnce({ ok: false, code: "STUDY_CARD_NOT_DUE" });
    fetchNextMock.mockResolvedValueOnce({ ok: false, code: "NETWORK_ERROR" });

    fireEvent.click(ratingButton("good", 3));

    expect((await screen.findByRole("alert")).textContent).toContain(t("errors.network"));
    expect(screen.getByRole("button", { name: t("retry") })).toBeTruthy();
  });
});

describe("study session errors: collection gone", () => {
  it("swaps to the not-found block when next answers COLLECTION_NOT_FOUND", async () => {
    fetchNextMock.mockResolvedValueOnce({ ok: false, code: "COLLECTION_NOT_FOUND" });
    renderSession();

    const heading = await screen.findByRole("heading", { level: 2 });

    expect(heading.textContent).toBe(collectionsT("notFound.title"));
    expect(screen.getByText(collectionsT("notFound.body"))).toBeTruthy();
    expect(
      screen.getByRole("link", { name: collectionsT("back") }).getAttribute("href"),
    ).toBe("/en/collections");
    expect(screen.queryByRole("alert")).toBeNull();
  });

  it("swaps to the not-found block when a rating answers COLLECTION_NOT_FOUND", async () => {
    await revealFirstCard();
    postReviewMock.mockResolvedValueOnce({ ok: false, code: "COLLECTION_NOT_FOUND" });

    fireEvent.click(ratingButton("good", 3));

    expect((await screen.findByRole("heading", { level: 2 })).textContent).toBe(
      collectionsT("notFound.title"),
    );
    expect(screen.queryByRole("group", { name: t("rating.label") })).toBeNull();
    await act(async () => {});
    expect(fetchNextMock).toHaveBeenCalledTimes(1);
  });
});

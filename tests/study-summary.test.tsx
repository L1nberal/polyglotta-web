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

import { localDayDiff, nextReviewKind } from "@/features/study/next-review";
import { fetchNextCard, postReview } from "@/features/study/study-api";
import { StudySession } from "@/features/study/StudySession";
import type { EmptyReason, StudyCard, StudySummary } from "@/features/study/types";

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
const collectionsT = translator("collections");

const ZONE = "Asia/Ho_Chi_Minh";
// 12:00 on 10 March 2026 in Ho Chi Minh City.
const NOW = new Date("2026-03-10T05:00:00Z");
const ZERO = { new: 0, learning: 0, review: 0 };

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

function doneBody(emptyReason: EmptyReason, summary: StudySummary) {
  return { ok: true, card: null, counts: ZERO, emptyReason, summary };
}

function finished(over: Partial<StudySummary> = {}) {
  return doneBody("finished", {
    studied: 3,
    correctPercent: 75,
    nextDue: { at: "2026-03-11T05:00:00Z", count: 12 },
    ...over,
  });
}

function studyCard(): StudyCard {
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
  };
}

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"], now: NOW });
  fetchNextMock.mockReset();
  postReviewMock.mockReset();
});

afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

describe("next-review: local day difference", () => {
  it("counts a local midnight even when the UTC dates are equal", () => {
    // 23:00 on 1 Jan and 01:00 on 2 Jan in Ho Chi Minh City, both 1 Jan in UTC.
    const before = "2026-01-01T16:00:00Z";
    const after = "2026-01-01T18:00:00Z";

    expect(before.slice(0, 10)).toBe(after.slice(0, 10));
    expect(localDayDiff(before, after, ZONE)).toBe(1);
  });

  it("is 0 for two instants on the same local day", () => {
    expect(localDayDiff("2026-01-01T01:00:00Z", "2026-01-01T15:00:00Z", ZONE)).toBe(0);
  });

  it("picks today, tomorrow or days", () => {
    expect(nextReviewKind(-1)).toBe("today");
    expect(nextReviewKind(0)).toBe("today");
    expect(nextReviewKind(1)).toBe("tomorrow");
    expect(nextReviewKind(2)).toBe("days");
  });
});

describe("study session: summary (D-20)", () => {
  it("shows the title, the counts and the tomorrow line with the card count", async () => {
    fetchNextMock.mockResolvedValueOnce(finished());
    renderSession();

    const heading = await screen.findByRole("heading", { level: 2 });

    expect(heading.textContent).toBe(t("summary.title"));
    expect(screen.getByText(t("summary.studied"))).toBeTruthy();
    expect(screen.getByText("3")).toBeTruthy();
    expect(screen.getByText("75%")).toBeTruthy();
    expect(screen.getByText(t("summary.nextTomorrow", { cards: "12 cards" }))).toBeTruthy();
    expect(screen.queryByText(t("summary.limitNote"))).toBeNull();
    await waitFor(() => expect(document.activeElement).toBe(heading));
  });

  it("hides the stat grid when nothing was studied", async () => {
    fetchNextMock.mockResolvedValueOnce(finished({ studied: 0, correctPercent: 0 }));
    renderSession();

    await screen.findByRole("heading", { level: 2 });

    expect(screen.queryByText(t("summary.studied"))).toBeNull();
    expect(screen.queryByText(t("summary.correct"))).toBeNull();
    expect(screen.getByText(t("summary.next"))).toBeTruthy();
  });

  it("says no reviews are scheduled when nextDue is null", async () => {
    fetchNextMock.mockResolvedValueOnce(finished({ nextDue: null }));
    renderSession();

    expect(await screen.findByText(t("summary.nextNone"))).toBeTruthy();
  });

  it("shows later today for a review on the same local day", async () => {
    fetchNextMock.mockResolvedValueOnce(
      finished({ nextDue: { at: "2026-03-10T14:00:00Z", count: 1 } }),
    );
    renderSession();

    expect(await screen.findByText(t("summary.nextToday", { cards: "1 card" }))).toBeTruthy();
  });

  it("shows in N days with the medium date in the browser zone", async () => {
    fetchNextMock.mockResolvedValueOnce(
      finished({ nextDue: { at: "2026-03-14T05:00:00Z", count: 2 } }),
    );
    renderSession();

    const date = new Intl.DateTimeFormat("en", { dateStyle: "medium", timeZone: ZONE }).format(
      new Date("2026-03-14T05:00:00Z"),
    );

    expect(
      await screen.findByText(t("summary.nextDays", { days: 4, date, cards: "2 cards" })),
    ).toBeTruthy();
    expect(date).toBe("Mar 14, 2026");
  });

  it("leads back to the collection and to all collections, and offers nothing else", async () => {
    fetchNextMock.mockResolvedValueOnce(finished());
    renderSession();
    await screen.findByRole("heading", { level: 2 });

    const links = screen.getAllByRole("link", { name: t("back") });

    expect(links.map((link) => link.getAttribute("href"))).toEqual([
      "/en/collections/col-1",
      "/en/collections/col-1",
    ]);
    expect(
      screen.getByRole("link", { name: collectionsT("back") }).getAttribute("href"),
    ).toBe("/en/collections");
    expect(screen.queryAllByRole("button")).toHaveLength(0);
  });
});

describe("study session: empty screens (D-20)", () => {
  it("renders the no-cards screen with both links", async () => {
    fetchNextMock.mockResolvedValueOnce(
      doneBody("no-cards", { studied: 0, correctPercent: 0, nextDue: null }),
    );
    renderSession();

    const heading = await screen.findByRole("heading", { level: 2 });

    expect(heading.textContent).toBe(t("empty.noCards.title"));
    expect(screen.getByText(t("empty.noCards.body"))).toBeTruthy();
    expect(
      screen.getByRole("link", { name: t("empty.noCards.cta") }).getAttribute("href"),
    ).toBe("/en/collections/col-1");
    expect(
      screen.getByRole("link", { name: collectionsT("emptyCta") }).getAttribute("href"),
    ).toBe("/en/analyze");
    await waitFor(() => expect(document.activeElement).toBe(heading));
  });

  it("renders the nothing-due screen with its next-review line", async () => {
    fetchNextMock.mockResolvedValueOnce(
      doneBody("nothing-due", {
        studied: 0,
        correctPercent: 0,
        nextDue: { at: "2026-03-11T05:00:00Z", count: 5 },
      }),
    );
    renderSession();

    const heading = await screen.findByRole("heading", { level: 2 });

    expect(heading.textContent).toBe(t("empty.nothingDue.title"));
    expect(screen.getByText(t("empty.nothingDue.body"))).toBeTruthy();
    expect(screen.getByText(t("summary.nextTomorrow", { cards: "5 cards" }))).toBeTruthy();
    await waitFor(() => expect(document.activeElement).toBe(heading));
  });

  it("renders the nothing-due screen without a next line when none exists", async () => {
    fetchNextMock.mockResolvedValueOnce(
      doneBody("nothing-due", { studied: 0, correctPercent: 0, nextDue: null }),
    );
    renderSession();
    await screen.findByRole("heading", { level: 2 });

    expect(screen.queryByText(t("summary.nextNone"))).toBeNull();
  });

  it("renders the limit screen on first load when nothing was rated in this visit", async () => {
    fetchNextMock.mockResolvedValueOnce(
      doneBody("limit-reached", { studied: 20, correctPercent: 90, nextDue: null }),
    );
    renderSession();

    const heading = await screen.findByRole("heading", { level: 2 });

    expect(heading.textContent).toBe(t("empty.limit.title"));
    expect(screen.getByText(t("empty.limit.body"))).toBeTruthy();
    expect(screen.queryByText(t("summary.limitNote"))).toBeNull();
    await waitFor(() => expect(document.activeElement).toBe(heading));
  });

  it("shows the summary with the limit note after a rating in this visit", async () => {
    fetchNextMock.mockResolvedValueOnce({
      ok: true,
      card: studyCard(),
      counts: { new: 1, learning: 0, review: 0 },
    });
    renderSession();
    const input = (await screen.findByLabelText(t("answer.label"))) as HTMLInputElement;

    fireEvent.keyDown(input, { key: "Enter" });
    postReviewMock.mockResolvedValueOnce({
      ...doneBody("limit-reached", { studied: 1, correctPercent: 0, nextDue: null }),
      applied: true,
    });
    fireEvent.click(
      screen.getByRole("button", { name: t("rating.buttonLabel", { rating: t("rating.again"), key: 1 }) }),
    );

    const heading = await screen.findByRole("heading", { level: 2 });

    expect(heading.textContent).toBe(t("summary.title"));
    expect(screen.getByText(t("summary.limitNote"))).toBeTruthy();
  });

  it("offers no study-ahead, extra-cards or reset control on any end screen", async () => {
    fetchNextMock.mockResolvedValueOnce(
      doneBody("limit-reached", { studied: 20, correctPercent: 90, nextDue: null }),
    );
    renderSession();
    await screen.findByRole("heading", { level: 2 });

    expect(screen.queryAllByRole("button")).toHaveLength(0);
  });
});

describe("study session: no client-side queue (D-21)", () => {
  it("asks the server again every time the page is opened", async () => {
    fetchNextMock.mockResolvedValue(finished());
    const first = renderSession();

    await screen.findByRole("heading", { level: 2 });
    first.unmount();
    renderSession();
    await act(async () => {});

    expect(fetchNextMock).toHaveBeenCalledTimes(2);
    expect(fetchNextMock).toHaveBeenLastCalledWith("col-1", ZONE);
  });
});

// @vitest-environment jsdom
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { ReactElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { NextIntlClientProvider, createTranslator } from "next-intl";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { loadCatalog } from "./helpers";

vi.mock("next/navigation", () => ({
  useRouter: () => ({ refresh: vi.fn(), push: vi.fn() }),
}));
vi.mock("@/features/study/study-api", () => ({
  browserTimeZone: () => "Asia/Ho_Chi_Minh",
  fetchNextCard: vi.fn(),
  postReview: vi.fn(),
}));

import { fetchNextCard } from "@/features/study/study-api";
import { StudySession } from "@/features/study/StudySession";
import { ConfettiBurst } from "@/features/illustration/ConfettiBurst";
import type { EmptyReason, StudyCard, StudySummary } from "@/features/study/types";

const fetchNextMock = fetchNextCard as unknown as ReturnType<typeof vi.fn>;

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

const COUNTS = { new: 2, learning: 0, review: 1 };
const ZERO = { new: 0, learning: 0, review: 0 };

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

async function renderPrompt() {
  fetchNextMock.mockResolvedValueOnce({ ok: true, card: studyCard(), counts: COUNTS });
  const view = renderSession();
  await screen.findByLabelText(t("answer.label"));

  return view;
}

function reveal(typed: string) {
  const input = screen.getByLabelText(t("answer.label")) as HTMLInputElement;
  fireEvent.change(input, { target: { value: typed } });
  fireEvent.keyDown(input, { key: "Enter" });
}

beforeEach(() => {
  fetchNextMock.mockReset();
});

afterEach(() => {
  cleanup();
  document.body.innerHTML = "";
});

describe("study refresh: card and heading (D-21, D-24)", () => {
  it("renders the prompt phase in one rounded study-prompt card", async () => {
    const { container } = await renderPrompt();
    const prompt = container.querySelectorAll('[data-motion="study-prompt"]');

    expect(prompt).toHaveLength(1);
    expect(prompt[0]?.className).toContain("rounded-2xl");
    expect(prompt[0]?.className).not.toContain("rounded-3xl");
    expect(prompt[0]?.className).toContain("p-6");
    expect(container.querySelectorAll('[data-motion="study-reveal"]')).toHaveLength(0);
  });

  it("keeps the 16px study h1 in Baloo 2 without a size change", async () => {
    await renderPrompt();
    const h1 = screen.getByRole("heading", { level: 1 });

    expect(h1.className).toContain("font-heading");
    expect(h1.className).toContain("text-base");
    expect(h1.className).toContain("font-semibold");
    expect(h1.className).toContain("tracking-normal");
  });
});

describe("study refresh: revealed card hooks (D-25)", () => {
  it("drops the prompt hook and wraps reveal, error slot and ratings in one study-reveal div", async () => {
    const { container } = await renderPrompt();
    reveal("went");

    expect(container.querySelectorAll('[data-motion="study-prompt"]')).toHaveLength(0);

    const wrappers = container.querySelectorAll('[data-motion="study-reveal"]');

    expect(wrappers).toHaveLength(1);

    const wrapper = wrappers[0] as HTMLElement;

    expect(wrapper.className).toContain("flex-col");
    expect(wrapper.className).toContain("gap-6");
    expect(wrapper.querySelector('[role="group"]')).not.toBeNull();
    expect(wrapper.textContent).toContain(t("verdict.correct"));
    expect(wrapper.parentElement?.className).toContain("rounded-2xl");
    expect(wrapper.parentElement?.className).not.toContain("rounded-3xl");

    // The cloze prompt stays outside the wrapper, first in the card.
    const cloze = container.querySelector(`[id]:has(+ [data-motion="study-reveal"])`);

    expect(cloze).not.toBeNull();
    expect(wrapper.contains(cloze)).toBe(false);
    expect(wrapper.parentElement?.firstElementChild).toBe(cloze);
  });

  it("marks the verdict icon and renders eight aria-hidden opacity-0 sparks", async () => {
    const { container } = await renderPrompt();
    reveal("went");

    const icon = container.querySelectorAll('[data-motion="verdict-icon"]');

    expect(icon).toHaveLength(1);
    expect(icon[0]?.getAttribute("data-verdict")).toBe("correct");

    const sparks = container.querySelectorAll('[data-motion="verdict-spark"]');

    expect(sparks).toHaveLength(8);

    for (const spark of sparks) {
      expect(spark.className).toContain("opacity-0");
      expect(spark.closest('[aria-hidden="true"]')).not.toBeNull();
    }

    expect(sparks[0]?.parentElement?.getAttribute("aria-hidden")).toBe("true");
  });

  it("reports the near verdict on the icon", async () => {
    const { container } = await renderPrompt();
    reveal("wnet");

    expect(
      container.querySelector('[data-motion="verdict-icon"]')?.getAttribute("data-verdict"),
    ).toBe("near");
  });

  it("keeps the verdict block neutral with no coral or green class", async () => {
    const { container } = await renderPrompt();
    reveal("went");

    const block = container.querySelector('[data-motion="verdict-icon"]')?.closest(".bg-muted");

    expect(block).not.toBeNull();
    expect(block?.className).toContain("border-foreground/40");
    expect(block?.outerHTML).not.toMatch(/coral|green|emerald|teal/);
  });

  it("gives the rating buttons the press scale without any per-rating colour", async () => {
    await renderPrompt();
    reveal("went");

    const buttons = screen.getAllByRole("button", { name: /\(key [1-4]\)/ });

    expect(buttons).toHaveLength(4);

    for (const button of buttons) {
      expect(button.className).toContain("motion-safe:active:scale-95");
      expect(button.className).not.toMatch(/coral|green|emerald|teal|sun|violet/);
    }
  });

  it("still moves focus to the suggested rating", async () => {
    await renderPrompt();
    reveal("went");

    const good = screen.getByRole("button", {
      name: t("rating.buttonLabel", { rating: t("rating.good"), key: 3 }),
    });

    expect(document.activeElement).toBe(good);
  });
});

describe("study refresh: collection gone (D-21)", () => {
  it("shows the h2 in Baloo 2 with focus on it", async () => {
    fetchNextMock.mockResolvedValueOnce({ ok: false, code: "COLLECTION_NOT_FOUND" });
    renderSession();

    const heading = await screen.findByRole("heading", { level: 2 });

    expect(heading.textContent).toBe(collectionsT("notFound.title"));
    expect(heading.className).toContain("font-heading");
    expect(heading.className).toContain("font-semibold");
    expect(heading.className).toContain("tracking-normal");
    expect(heading.getAttribute("tabindex")).toBe("-1");
    expect(document.activeElement).toBe(heading);
  });
});

function doneBody(emptyReason: EmptyReason, summary: StudySummary) {
  return { ok: true, card: null, counts: ZERO, emptyReason, summary };
}

describe("study refresh: summary (D-21, D-24, D-25)", () => {
  async function renderSummary(studied = 3, correctPercent = 75) {
    fetchNextMock.mockResolvedValueOnce(
      doneBody("finished", {
        studied,
        correctPercent,
        nextDue: { at: "2099-03-11T05:00:00Z", count: 12 },
      }),
    );
    const view = renderSession();
    const heading = await screen.findByRole("heading", { level: 2 });

    return { ...view, heading };
  }

  it("keeps the focused h2 inside one study-summary wrapper, in Baloo 2", async () => {
    const { container, heading } = await renderSummary();
    const wrappers = container.querySelectorAll('[data-motion="study-summary"]');

    expect(wrappers).toHaveLength(1);
    expect(wrappers[0]?.contains(heading)).toBe(true);
    expect(heading.textContent).toBe(t("summary.title"));
    expect(heading.className).toContain("font-heading");
    expect(heading.className).toContain("font-semibold");
    expect(heading.className).toContain("tracking-normal");
    expect(heading.getAttribute("tabindex")).toBe("-1");
    await waitFor(() => expect(document.activeElement).toBe(heading));
  });

  it("shows one confetti box of twelve opacity-0 pieces with no text", async () => {
    const { container } = await renderSummary();
    const boxes = container.querySelectorAll('[data-motion="confetti"]');

    expect(boxes).toHaveLength(1);

    const box = boxes[0] as HTMLElement;

    expect(box.getAttribute("aria-hidden")).toBe("true");
    expect(box.textContent).toBe("");

    const pieces = box.querySelectorAll("[data-confetti-piece]");

    expect(pieces).toHaveLength(12);

    for (const piece of pieces) {
      expect(piece.className).toContain("opacity-0");
    }
  });

  it("shows one aria-hidden cheer mascot and two aria-hidden sparkles outside the stat tiles", async () => {
    const { container } = await renderSummary();
    const mascots = container.querySelectorAll('[data-motion="summary-mascot"] svg');

    expect(mascots).toHaveLength(1);
    expect(mascots[0]?.getAttribute("data-mascot-mood")).toBe("cheer");
    expect(mascots[0]?.getAttribute("width")).toBe("96");
    expect(mascots[0]?.getAttribute("aria-hidden")).toBe("true");

    const sparkles = [...container.querySelectorAll("svg")].filter(
      (svg) => svg.getAttribute("viewBox") === "0 0 24 24" && svg.classList.contains("pointer-events-none"),
    );

    expect(sparkles).toHaveLength(2);
    expect(sparkles.map((svg) => svg.getAttribute("width")).sort()).toEqual(["16", "24"]);

    for (const sparkle of sparkles) {
      expect(sparkle.getAttribute("aria-hidden")).toBe("true");
      expect(sparkle.closest('[data-motion="stat-tile"]')).toBeNull();
    }

    for (const tile of container.querySelectorAll('[data-motion="stat-tile"]')) {
      expect(tile.querySelector("svg")).toBeNull();
    }
  });

  it("renders two tinted stat tiles whose numbers equal the summary values", async () => {
    const { container } = await renderSummary(7, 60);
    const tiles = [...container.querySelectorAll('[data-motion="stat-tile"]')] as HTMLElement[];

    expect(tiles).toHaveLength(2);
    expect(tiles[0]?.className).toContain("bg-teal-tint");
    expect(tiles[1]?.className).toContain("bg-sun-tint");

    for (const tile of tiles) {
      expect(tile.className).toContain("rounded-2xl");
      expect(tile.className).toContain("p-4");
    }

    expect(tiles[0]?.textContent).toContain(t("summary.studied"));
    expect(tiles[0]?.querySelector("p.text-2xl")?.textContent).toBe("7");
    expect(tiles[1]?.textContent).toContain(t("summary.correct"));
    expect(tiles[1]?.querySelector("p.text-2xl")?.textContent).toBe("60%");
  });

  it("shows no stat tiles when nothing was studied", async () => {
    const { container } = await renderSummary(0, 0);

    expect(container.querySelectorAll('[data-motion="stat-tile"]')).toHaveLength(0);
  });
});

describe("study refresh: empty states (D-21, D-24, D-25)", () => {
  const cases: Array<[string, EmptyReason, "noCards" | "nothingDue" | "limit"]> = [
    ["no-cards", "no-cards", "noCards"],
    ["nothing-due", "nothing-due", "nothingDue"],
    ["limit", "limit-reached", "limit"],
  ];

  for (const [name, reason, copyKey] of cases) {
    it(`shows one empty-art mascot and keeps focus on the h2 (${name})`, async () => {
      fetchNextMock.mockResolvedValueOnce(
        doneBody(reason, { studied: 0, correctPercent: 0, nextDue: null }),
      );
      const { container } = renderSession();
      const heading = await screen.findByRole("heading", { level: 2 });

      expect(heading.textContent).toBe(t(`empty.${copyKey}.title`));
      expect(heading.className).toContain("font-heading");
      expect(heading.className).toContain("tracking-normal");
      expect(heading.getAttribute("tabindex")).toBe("-1");
      await waitFor(() => expect(document.activeElement).toBe(heading));

      const art = container.querySelectorAll('[data-motion="empty-art"]');

      expect(art).toHaveLength(1);

      const mascot = art[0]?.querySelector("svg");

      expect(mascot?.getAttribute("aria-hidden")).toBe("true");
      expect(mascot?.getAttribute("width")).toBe("96");
      expect(mascot?.getAttribute("data-mascot-mood")).toBe("think");
    });
  }
});

describe("study refresh: ConfettiBurst (illustration rules)", () => {
  it("is aria-hidden, pointer-events-none, 192 x 96 and text-free", () => {
    const markup = renderToStaticMarkup(<ConfettiBurst />);
    const root = markup.match(/^<[^>]+>/)?.[0] ?? "";

    expect(root).toContain('aria-hidden="true"');
    expect(root).toContain("pointer-events-none");
    expect(root).toContain("h-24");
    expect(root).toContain("w-48");
    expect(markup.replace(/<[^>]*>/g, "").trim()).toBe("");
    expect(markup).not.toMatch(/role=|<title|<img|<image|https?:\/\//);
    expect(markup.match(/data-confetti-piece/g)).toHaveLength(12);
    expect(markup.match(/opacity-0/g)).toHaveLength(12);

    for (const tone of ["bg-coral", "bg-teal", "bg-sun", "bg-violet"]) {
      expect(markup).toContain(tone);
    }
  });

  it("imports no GSAP", () => {
    const source = readFileSync(
      resolve(process.cwd(), "src/features/illustration/ConfettiBurst.tsx"),
      "utf8",
    );

    expect(source).not.toMatch(/gsap/);
  });
});

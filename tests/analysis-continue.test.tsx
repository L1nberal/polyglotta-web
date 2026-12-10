// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { NextIntlClientProvider } from "next-intl";
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { loadCatalog } from "./helpers";
import type { AnalysisResult } from "@/features/analysis/types";

vi.mock("@/features/analysis/analysis-api", () => ({
  API_URL: "http://localhost:4000",
  postAnalysis: vi.fn(),
}));

import { postAnalysis } from "@/features/analysis/analysis-api";
import { AnalysisWorkspace } from "@/features/analysis/AnalysisWorkspace";

const postAnalysisMock = postAnalysis as unknown as ReturnType<typeof vi.fn>;
const TEXT = "The dog runs fast today and the cat sleeps while birds sing loudly in tall green trees near our quiet old house every morning.";

/** A result whose first `count` words (after skipping `from`) are analyzed, entry ids in reading order. */
function resultWith(count: number, from = 0): AnalysisResult {
  const words = [...TEXT.matchAll(/\p{L}+/gu)].slice(from, from + count);

  return {
    analysisId: "a".repeat(64),
    text: TEXT,
    targetLanguage: "en",
    nativeLanguage: "vi",
    entries: words.map((match, id) => ({
      id,
      lemma: match[0].toLowerCase(),
      surface: match[0],
      pos: "other",
      cefr: "A1",
      stop: false,
      meaning: null,
      phonetic: null,
      example: null,
    })),
    occurrences: words.map((match, id) => ({ start: match.index, end: match.index + match[0].length, entryId: id })),
  } as AnalysisResult;
}

function renderAndScan() {
  render(
    <NextIntlClientProvider locale="en" messages={loadCatalog("en")} timeZone="UTC">
      <AnalysisWorkspace targetLanguage="en" targetName="English" />
    </NextIntlClientProvider>,
  );
  fireEvent.change(screen.getByLabelText("Passage in English"), { target: { value: TEXT } });
  fireEvent.click(screen.getByRole("button", { name: "Scan text" }));
}

async function flush() {
  await act(async () => {
    await Promise.resolve();
  });
}

beforeEach(() => {
  vi.useFakeTimers();
});

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  postAnalysisMock.mockReset();
});

async function tapScanRest() {
  fireEvent.click(screen.getByRole("button", { name: "Scan the rest" }));
  await flush();
}

describe("continuing an incomplete result", () => {
  it("shows the part so far with a button and never sends the passage again on its own", async () => {
    postAnalysisMock.mockResolvedValueOnce({ ok: true, result: resultWith(4), complete: false });
    renderAndScan();
    await flush();

    expect(screen.getByRole("heading", { level: 1, name: "Your vocabulary" })).toBeTruthy();
    expect(document.querySelector("[data-continue-status]")?.textContent).toContain(
      "This passage isn't fully scanned yet.",
    );

    await act(async () => {
      vi.advanceTimersByTime(120_000);
    });
    await flush();

    expect(postAnalysisMock).toHaveBeenCalledTimes(1);
    expect(screen.getByRole("button", { name: "Scan the rest" })).toBeTruthy();
  });

  it("continues on a tap with a spinner while it runs, and drops the notice once complete", async () => {
    let finish: (value: unknown) => void = () => {};
    postAnalysisMock
      .mockResolvedValueOnce({ ok: true, result: resultWith(4), complete: false })
      .mockReturnValueOnce(new Promise((resolve) => (finish = resolve)));
    renderAndScan();
    await flush();
    await tapScanRest();

    expect(postAnalysisMock).toHaveBeenCalledTimes(2);
    expect(postAnalysisMock.mock.calls[1]?.[0]).toBe(TEXT);
    expect(document.querySelector("[data-continue-status]")?.textContent).toContain("Scanning the rest of the passage...");
    expect(document.querySelector("[data-continue-status] .animate-spin")).not.toBeNull();
    expect(screen.queryByRole("button", { name: "Scan the rest" })).toBeNull();

    await act(async () => {
      finish({ ok: true, result: resultWith(9), complete: true });
    });
    await flush();

    expect(document.querySelector("[data-continue-status]")).toBeNull();
  });

  it("keeps the learner's selection when a continuation adds words", async () => {
    postAnalysisMock
      .mockResolvedValueOnce({ ok: true, result: resultWith(4), complete: false })
      .mockResolvedValueOnce({ ok: true, result: resultWith(9), complete: true });
    renderAndScan();
    await flush();

    const dog = document.querySelector('button[data-entry-id="1"]') as HTMLButtonElement;
    fireEvent.click(dog);
    expect(dog.getAttribute("aria-pressed")).toBe("true");

    await tapScanRest();

    expect(postAnalysisMock).toHaveBeenCalledTimes(2);
    expect(document.querySelector('button[data-entry-id="1"]')?.getAttribute("aria-pressed")).toBe("true");
    expect(document.querySelector('button[data-entry-id="8"]')).not.toBeNull();
  });

  it("follows a selected word to its new id when a continuation adds a word before it", async () => {
    // First "dog runs fast today" (dog is id 0), then from "The" on (dog becomes id 1).
    postAnalysisMock
      .mockResolvedValueOnce({ ok: true, result: resultWith(4, 1), complete: false })
      .mockResolvedValueOnce({ ok: true, result: resultWith(9), complete: true });
    renderAndScan();
    await flush();

    fireEvent.click(document.querySelector('button[data-entry-id="0"]') as HTMLButtonElement);
    expect(document.querySelector('button[data-entry-id="0"]')?.getAttribute("aria-pressed")).toBe("true");

    await tapScanRest();

    expect(document.querySelector('button[data-entry-id="1"]')?.textContent).toBe("dog");
    expect(document.querySelector('button[data-entry-id="1"]')?.getAttribute("aria-pressed")).toBe("true");
    expect(document.querySelector('button[data-entry-id="0"]')?.getAttribute("aria-pressed")).toBe("false");
  });

  it("drops a continuation that answers after the learner started a new scan", async () => {
    let finish: (value: unknown) => void = () => {};
    postAnalysisMock
      .mockResolvedValueOnce({ ok: true, result: resultWith(3), complete: false })
      .mockReturnValueOnce(new Promise((resolve) => (finish = resolve)));
    renderAndScan();
    await flush();
    await tapScanRest();

    fireEvent.click(screen.getByRole("button", { name: "Scan new text" }));
    await act(async () => {
      finish({ ok: true, result: resultWith(9), complete: true });
    });
    await flush();

    expect(screen.queryByRole("heading", { level: 1, name: "Your vocabulary" })).toBeNull();
  });
});

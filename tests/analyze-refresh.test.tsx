// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { NextIntlClientProvider } from "next-intl";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { flatten, loadCatalog } from "./helpers";
import type { AnalysisEntry, AnalysisResult } from "@/features/analysis/types";
import type { CollectionSummary } from "@/features/collections/types";
import type { SegmentSummary } from "@/features/analysis/youtube/youtube-api";

vi.mock("@/features/analysis/analysis-api", () => ({
  API_URL: "http://localhost:4000",
  postAnalysis: vi.fn(),
  saveWords: vi.fn(),
  fetchPresentIds: vi.fn(),
}));

import { fetchPresentIds, postAnalysis, saveWords } from "@/features/analysis/analysis-api";
import { AnalysisWorkspace } from "@/features/analysis/AnalysisWorkspace";
import { CollectionChoiceProvider } from "@/features/analysis/CollectionChoiceContext";
import { SegmentPicker } from "@/features/analysis/youtube/SegmentPicker";

const postAnalysisMock = postAnalysis as unknown as ReturnType<typeof vi.fn>;
const saveWordsMock = saveWords as unknown as ReturnType<typeof vi.fn>;
const presentMock = fetchPresentIds as unknown as ReturnType<typeof vi.fn>;
const en = flatten(loadCatalog("en"));

const PASSAGE = "The farmers produce fresh food every day.";

function renderWorkspace() {
  return render(
    <NextIntlClientProvider locale="en" messages={loadCatalog("en")} timeZone="UTC">
      <AnalysisWorkspace targetLanguage="en" targetName="English" />
    </NextIntlClientProvider>,
  );
}

/** Nothing the motion recipes animate may be hidden at rest (UI-SPEC safety rule 2). */
function expectNothingPreHidden() {
  for (const el of document.querySelectorAll("[data-motion]")) {
    expect(el.getAttribute("class") ?? "").not.toMatch(/\b(opacity-0|invisible)\b/);
    expect(el.getAttribute("style")).toBeNull();
  }

  for (const el of document.querySelectorAll("[data-tour]")) {
    // Stop at <body>: the document root carries unrelated attributes, not part of this screen.
    for (let node: Element | null = el; node && node !== document.body; node = node.parentElement) {
      expect(node.getAttribute("class") ?? "").not.toMatch(/\b(opacity-0|invisible)\b/);
      // Radix TabsContent sets a transient animation-duration: only hiding styles matter here.
      expect(node.getAttribute("style") ?? "").not.toMatch(/opacity|visibility|display|transform/);
    }
  }
}

beforeEach(() => {
  postAnalysisMock.mockReset();
  saveWordsMock.mockReset();
  presentMock.mockReset();
  presentMock.mockResolvedValue({ ok: true, entryIds: [] });
});

afterEach(() => {
  cleanup();
});

describe("Analyze idle screen (D-21, D-24)", () => {
  it("has a Baloo 2 heading, a text-free art cluster and a colourful input bar", () => {
    renderWorkspace();

    const h1 = screen.getByRole("heading", { level: 1 });
    expect(h1.className).toContain("font-heading");
    expect(h1.className).toContain("tracking-normal");
    expect(h1.className).not.toContain("tracking-tight");

    const art = document.querySelectorAll('[data-motion="analyze-art"]');
    expect(art).toHaveLength(1);
    expect(art[0]!.getAttribute("aria-hidden")).toBe("true");
    expect(art[0]!.textContent).toBe("");

    const card = document.querySelector('[data-slot="card"]')!;
    const bar = card.querySelector(".bg-linear-to-r");
    expect(bar).not.toBeNull();
    expect(bar!.getAttribute("aria-hidden")).toBe("true");

    expect(document.querySelector('[data-tour="input"]')).not.toBeNull();
    expect(document.querySelector('[data-tour="scan"]')).not.toBeNull();
    expect(screen.getByLabelText("Passage in English").className).toContain("min-h-64");
    expectNothingPreHidden();
  });
});

describe("Analyze scanning state (D-21, D-22)", () => {
  it("shows three aria-hidden bouncing dots after, not inside, the status text", () => {
    postAnalysisMock.mockReturnValue(new Promise(() => {}));
    renderWorkspace();

    fireEvent.change(screen.getByLabelText("Passage in English"), { target: { value: PASSAGE } });
    fireEvent.click(screen.getByRole("button", { name: en["analysis.scan"] }));

    const status = screen.getByRole("status");
    expect(status.textContent).toBe(en["analysis.statusScanning"]);
    expect(status.querySelector("[aria-hidden]")).toBeNull();

    const dots = document.querySelectorAll(".motion-safe\\:animate-dot-bounce");
    expect(dots).toHaveLength(3);

    for (const dot of dots) {
      expect(dot.closest('[aria-hidden="true"]')).not.toBeNull();
      expect(status.contains(dot)).toBe(false);
    }

    expectNothingPreHidden();
  });
});

const DEFAULT_ID = "11111111-1111-4111-8111-111111111111";
const COLLECTIONS: CollectionSummary[] = [
  {
    id: DEFAULT_ID,
    name: null,
    isDefault: true,
    cardCount: 0,
    createdAt: "2026-11-01T00:00:00.000Z",
    updatedAt: "2026-11-01T00:00:00.000Z",
  },
];

function entry(id: number, lemma: string, pos: AnalysisEntry["pos"]): AnalysisEntry {
  return { id, lemma, surface: lemma, pos, cefr: "A1", stop: false, meaning: null, phonetic: null, example: null };
}

const RESULT: AnalysisResult = {
  analysisId: "c".repeat(64),
  text: "The dog chased home",
  targetLanguage: "en",
  nativeLanguage: "vi",
  entries: [entry(0, "dog", "noun"), entry(1, "chase", "verb"), entry(2, "home", "noun")],
  occurrences: [
    { start: 4, end: 7, entryId: 0 },
    { start: 8, end: 14, entryId: 1 },
    { start: 15, end: 19, entryId: 2 },
  ],
};

async function scanToResult() {
  postAnalysisMock.mockResolvedValue({ ok: true, result: RESULT });
  render(
    <NextIntlClientProvider locale="en" messages={loadCatalog("en")} timeZone="UTC">
      <CollectionChoiceProvider collections={COLLECTIONS}>
        <AnalysisWorkspace targetLanguage="en" targetName="English" />
      </CollectionChoiceProvider>
    </NextIntlClientProvider>,
  );
  fireEvent.change(screen.getByRole("textbox"), { target: { value: "x".repeat(25) } });
  fireEvent.click(screen.getByRole("button", { name: en["analysis.scan"] }));
  await screen.findByRole("heading", { level: 1, name: en["analysis.resultTitle"] });
}

describe("Analyze mode tabs (D-35, G-06-3.2)", () => {
  it("keep the moderate radius: a 12px list and 8px triggers, no pill override", () => {
    render(
      <NextIntlClientProvider locale="en" messages={loadCatalog("en")} timeZone="UTC">
        <CollectionChoiceProvider collections={COLLECTIONS}>
          <AnalysisWorkspace targetLanguage="en" targetName="English" />
        </CollectionChoiceProvider>
      </NextIntlClientProvider>,
    );
    const list = document.querySelector('[data-slot="tabs-list"]')!;
    expect(list.className).toContain("rounded-xl");
    expect(list.className).not.toContain("rounded-full");
    const triggers = Array.from(document.querySelectorAll('[data-slot="tabs-trigger"]'));
    expect(triggers).toHaveLength(2);
    for (const trigger of triggers) {
      expect(trigger.className).toContain("rounded-lg");
      expect(trigger.className).not.toContain("rounded-full");
    }
  });
});

describe("Analyze result screen (D-21, D-24, D-25)", () => {
  it("carries the motion hooks, inert and nothing pre-hidden", async () => {
    await scanToResult();

    const h1 = screen.getByRole("heading", { level: 1 });
    expect(h1.className).toContain("font-heading");
    expect(document.querySelectorAll('[data-motion="result"]')).toHaveLength(1);
    expect(document.querySelectorAll('[data-motion="result-panel"]')).toHaveLength(1);

    const overlays = document.querySelectorAll("[data-motion-overlay]");
    expect(overlays).toHaveLength(1);
    expect(overlays[0]!.getAttribute("aria-hidden")).toBe("true");
    expect(overlays[0]!.textContent).toBe("");
    expect(overlays[0]!.childElementCount).toBe(0);
    expect(overlays[0]!.className).toContain("pointer-events-none");
    expect(overlays[0]!.className).toContain("overflow-hidden");
    expect(overlays[0]!.parentElement!.className).toContain("relative");

    const words = document.querySelector('[data-tour="words"]')!;
    const rows = Array.from(words.querySelectorAll("li"));
    expect(rows).toHaveLength(3);

    for (const row of rows) {
      expect(row.getAttribute("data-motion")).toBe("word-row");
      expect(row.className).toContain("rounded-lg");
    }

    // A check icon appears only on a selected row button.
    expect(words.querySelectorAll('li button [data-motion="row-check"]')).toHaveLength(0);
    fireEvent.click(rows[0]!.querySelector("button")!);
    const checks = words.querySelectorAll('li button [data-motion="row-check"]');
    expect(checks).toHaveLength(1);
    expect(checks[0]!.getAttribute("aria-hidden")).toBe("true");

    expectNothingPreHidden();
  });

  it("keeps the passage panel and the words card free of decoration", async () => {
    await scanToResult();

    const panels = [
      document.querySelector('[data-motion="result-panel"]')!,
      document.querySelector('[data-tour="words"]')!,
    ];

    for (const panel of panels) {
      expect(panel.className).toContain("rounded-2xl");
      expect(panel.className).not.toMatch(/bg-(band|coral|sun|violet|teal)/);
      expect(panel.className).not.toMatch(/-tint/);

      for (const node of [panel, ...Array.from(panel.querySelectorAll("*"))]) {
        const cls = node.getAttribute("class") ?? "";
        expect(cls).not.toMatch(/bg-band-|bg-linear|blob|bubble|from-coral|-tint\b/);
      }
    }

    const count = document.querySelector('[data-tour="words"] [data-slot="card-title"] span:last-child')!;
    expect(count.className).toContain("font-sans");
  });

  it("shows the save check beside, never inside, the success status", async () => {
    saveWordsMock.mockResolvedValue({ ok: true, saved: [0] });
    await scanToResult();

    expect(document.querySelector('[data-motion="save-check"]')).toBeNull();

    fireEvent.click(document.querySelector<HTMLButtonElement>("li button")!);
    fireEvent.click(document.querySelector<HTMLButtonElement>("button[data-variant='default']")!);

    await waitFor(() => expect(document.querySelector('[data-motion="save-check"]')).not.toBeNull());

    const check = document.querySelector('[data-motion="save-check"]')!;
    expect(check.getAttribute("aria-hidden")).toBe("true");

    for (const status of document.querySelectorAll('[role="status"]')) {
      expect(status.contains(check)).toBe(false);
    }

    const bar = check.closest("div.sticky")!;
    expect(bar.className).toContain("sticky bottom-0");
    expect(bar.className).toContain("bg-card");
    expect(bar.className).toContain("border-t");
  });
});

describe("YouTube skin and ring rule (D-21)", () => {
  it("gives the segment heading the Baloo 2 heading classes", () => {
    const segments: SegmentSummary[] = [
      { index: 0, startSec: 0, endSec: 60, codePoints: 20, preview: "Hello", text: "Hello there" },
    ];
    render(
      <NextIntlClientProvider locale="en" messages={loadCatalog("en")} timeZone="UTC">
        <SegmentPicker
          segments={segments}
          targetLanguage="en"
          pickedIndex={null}
          busy={false}
          slow={false}
          focusSignal={0}
          focusIndex={null}
          partFocusCount={0}
          onPick={() => {}}
        />
      </NextIntlClientProvider>,
    );

    const h2 = screen.getByRole("heading", { level: 2 });
    expect(h2.className).toContain("font-heading");
    expect(h2.className).toContain("tracking-normal");
  });

  it("keeps no 50%-alpha focus ring under src/features/analysis", () => {
    const walk = (dir: string): string[] =>
      readdirSync(dir, { withFileTypes: true }).flatMap((item) =>
        item.isDirectory() ? walk(join(dir, item.name)) : [join(dir, item.name)],
      );

    for (const file of walk(join(__dirname, "../src/features/analysis"))) {
      expect(readFileSync(file, "utf8"), file).not.toContain("ring-ring/50");
    }
  });
});

// @vitest-environment jsdom
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { NextIntlClientProvider } from "next-intl";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { flatten, loadCatalog } from "./helpers";
import { chooseOption, installSelectPolyfills, optionLabels, selectedLabel } from "./helpers-select";
import type { AnalysisEntry, AnalysisResult } from "@/features/analysis/types";
import type { CollectionSummary } from "@/features/collections/types";

vi.mock("@/features/analysis/analysis-api", () => ({
  API_URL: "http://localhost:4000",
  postAnalysis: vi.fn(),
  saveWords: vi.fn(),
  // The advisory already-saved lookup: nothing is present in these tests.
  fetchPresentIds: vi.fn(async () => ({ ok: true, entryIds: [] })),
}));
vi.mock("@/features/collections/collections-api", () => ({
  createCollection: vi.fn(),
  renameCollection: vi.fn(),
  deleteCollection: vi.fn(),
}));

import { postAnalysis, saveWords } from "@/features/analysis/analysis-api";
import { AnalysisWorkspace } from "@/features/analysis/AnalysisWorkspace";
import { CollectionChoiceProvider } from "@/features/analysis/CollectionChoiceContext";
import { createCollection } from "@/features/collections/collections-api";

const postAnalysisMock = postAnalysis as unknown as ReturnType<typeof vi.fn>;
const saveWordsMock = saveWords as unknown as ReturnType<typeof vi.fn>;
const createMock = createCollection as unknown as ReturnType<typeof vi.fn>;
const en = flatten(loadCatalog("en"));

beforeAll(() => {
  installSelectPolyfills();
});

afterEach(() => {
  cleanup();
  postAnalysisMock.mockReset();
  saveWordsMock.mockReset();
  createMock.mockReset();
});

function entry(id: number, lemma: string, pos: AnalysisEntry["pos"], stop = false): AnalysisEntry {
  return {
    id,
    lemma,
    surface: lemma,
    pos,
    cefr: "A1",
    stop,
    meaning: `meaning of ${lemma}`,
    phonetic: null,
    example: null,
  };
}

const ANALYSIS_ID = "b".repeat(64);
const DEFAULT_ID = "11111111-1111-4111-8111-111111111111";
const TRAVEL_ID = "22222222-2222-4222-8222-222222222222";
const VERBS_ID = "33333333-3333-4333-8333-333333333333";

function summary(id: string, name: string | null, isDefault = false): CollectionSummary {
  return {
    id,
    name,
    isDefault,
    cardCount: 0,
    createdAt: "2026-11-01T00:00:00.000Z",
    updatedAt: "2026-11-01T00:00:00.000Z",
  };
}

const COLLECTIONS = [summary(DEFAULT_ID, null, true), summary(TRAVEL_ID, "Travel")];
const VERBS = summary(VERBS_ID, "Verbs");

const RESULT: AnalysisResult = {
  analysisId: ANALYSIS_ID,
  text: "The dog chased home",
  targetLanguage: "en",
  nativeLanguage: "vi",
  entries: [
    entry(0, "the", "determiner", true),
    entry(1, "dog", "noun"),
    entry(2, "chase", "verb"),
    entry(3, "home", "noun"),
  ],
  occurrences: [
    { start: 0, end: 3, entryId: 0 },
    { start: 4, end: 7, entryId: 1 },
    { start: 8, end: 14, entryId: 2 },
    { start: 15, end: 19, entryId: 3 },
  ],
};

async function scan() {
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

function passageWord(entryId: number): HTMLButtonElement {
  const word = document.querySelector<HTMLButtonElement>(`button[data-entry-id='${entryId}']`);
  if (!word) throw new Error(`no passage word for entry ${entryId}`);
  return word;
}

/** The trigger is looked up by DOM: an open dialog hides the rest of the page from role queries. */
function collectionSelect(): HTMLButtonElement {
  const trigger = document.querySelector<HTMLButtonElement>('[data-slot="select-trigger"]');
  if (!trigger) throw new Error("no collection select");
  return trigger;
}

function currentLabel(): string {
  return selectedLabel(collectionSelect());
}

/** Picks the "+ New collection" item, then waits for the name dialog (it opens after the list closes). */
async function chooseNewCollection() {
  chooseOption(collectionSelect(), en["analysis.newCollectionOption"]!);
  await screen.findByRole("dialog");
}

function nameInput(): HTMLInputElement {
  return screen.getByLabelText(en["collections.name.label"]!) as HTMLInputElement;
}

function typeName(value: string) {
  fireEvent.change(nameInput(), { target: { value } });
}

function submitDialog(label: string) {
  fireEvent.click(screen.getByRole("button", { name: label }));
}

/** The footer Cancel button (the X close button shares its accessible name). */
function cancelDialog() {
  const cancel = screen
    .getAllByRole("button", { name: en["collections.cancel"] })
    .find((button) => button.textContent === en["collections.cancel"]);
  if (!cancel) throw new Error("no Cancel button");
  fireEvent.click(cancel);
}

async function dialogClosed() {
  await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
}

function barText(): string {
  return screen
    .getAllByRole("status")
    .map((node) => node.textContent ?? "")
    .join(" | ");
}

function countText(): string {
  const node = screen
    .getAllByRole("status")
    .find((status) => /selected/i.test(status.textContent ?? ""));
  return node?.textContent ?? "";
}

function saveButton(): HTMLButtonElement {
  // Only called while the name dialog is closed, so the bar's button is the only filled one.
  const button = document.querySelector<HTMLButtonElement>("button[data-variant='default']");
  if (!button) throw new Error("no Save words button");
  return button;
}

describe("+ New collection option (D-07)", () => {
  it("is the last option and opens the create dialog while the select keeps its previous value", async () => {
    await scan();

    expect(optionLabels(collectionSelect())).toEqual([
      "My words (default)",
      "Travel",
      en["analysis.newCollectionOption"],
    ]);

    chooseOption(collectionSelect(), "Travel");
    await chooseNewCollection();

    expect(screen.getByRole("dialog", { name: en["collections.name.createTitle"] })).toBeTruthy();
    expect(currentLabel()).toBe("Travel");
  });

  it("moves focus into the name field, and Escape and Cancel return it to the Save-to trigger", async () => {
    await scan();

    await chooseNewCollection();
    await waitFor(() => expect(document.activeElement).toBe(nameInput()));

    fireEvent.keyDown(screen.getByRole("dialog"), { key: "Escape", code: "Escape" });
    await dialogClosed();
    await waitFor(() => expect(document.activeElement).toBe(collectionSelect()));

    await chooseNewCollection();
    await waitFor(() => expect(document.activeElement).toBe(nameInput()));

    cancelDialog();
    await dialogClosed();
    await waitFor(() => expect(document.activeElement).toBe(collectionSelect()));
    expect(currentLabel()).toBe("My words (default)");
  });

  it("never sends the sentinel to a save", async () => {
    saveWordsMock.mockResolvedValue({ ok: true, saved: [1] });
    await scan();

    fireEvent.click(passageWord(1));
    await chooseNewCollection();
    cancelDialog();
    await dialogClosed();
    fireEvent.click(saveButton());

    await waitFor(() => expect(saveWordsMock).toHaveBeenCalledTimes(1));
    expect(saveWordsMock).toHaveBeenCalledWith(DEFAULT_ID, ANALYSIS_ID, [1], RESULT.entries.length);
  });

  it("with 2 selected words shows the create-and-save hint and the Create and save submit", async () => {
    await scan();

    fireEvent.click(passageWord(1));
    fireEvent.click(passageWord(3));
    await chooseNewCollection();

    expect(screen.getByText("2 selected words will be saved to it.")).toBeTruthy();
    expect(screen.getByRole("button", { name: en["analysis.createAndSave"] })).toBeTruthy();
  });

  it("with 0 selected words shows the plain create copy and only creates and selects the collection", async () => {
    createMock.mockResolvedValue({ ok: true, collection: VERBS });
    await scan();

    await chooseNewCollection();

    expect(screen.queryByText(/selected words? will be saved/)).toBeNull();
    expect(screen.queryByRole("button", { name: en["analysis.createAndSave"] })).toBeNull();

    typeName("Verbs");
    submitDialog(en["collections.name.create"]!);

    await dialogClosed();
    expect(createMock).toHaveBeenCalledWith("Verbs");
    expect(saveWordsMock).not.toHaveBeenCalled();
    expect(currentLabel()).toBe("Verbs");
    expect(barText()).not.toContain("Saved");
  });
});

describe("create and save in one step", () => {
  it("creates the collection, saves the words into the new id, selects it and reports the save", async () => {
    createMock.mockResolvedValue({ ok: true, collection: VERBS });
    saveWordsMock.mockResolvedValue({ ok: true, saved: [1, 3] });
    await scan();

    fireEvent.click(passageWord(3));
    fireEvent.click(passageWord(1));
    await chooseNewCollection();
    typeName("Verbs");
    submitDialog(en["analysis.createAndSave"]!);

    await dialogClosed();

    expect(createMock).toHaveBeenCalledWith("Verbs");
    expect(saveWordsMock).toHaveBeenCalledTimes(1);
    expect(saveWordsMock).toHaveBeenCalledWith(VERBS_ID, ANALYSIS_ID, [1, 3], RESULT.entries.length);
    expect(createMock.mock.invocationCallOrder[0]!).toBeLessThan(
      saveWordsMock.mock.invocationCallOrder[0]!,
    );

    const labels = optionLabels(collectionSelect());
    expect(labels).toEqual([
      "My words (default)",
      "Travel",
      "Verbs",
      en["analysis.newCollectionOption"],
    ]);
    expect(currentLabel()).toBe("Verbs");
    expect(barText()).toContain("Saved 2 words to Verbs.");
    expect(countText()).toBe("No words selected");

    const link = screen.getByRole("link", { name: en["analysis.viewSaved"] });
    expect(link.getAttribute("href")).toBe(`/en/collections/${VERBS_ID}`);
  });

  it.each([
    ["COLLECTION_NAME_TAKEN", "collections.errors.nameTaken"],
    ["COLLECTION_LIMIT_REACHED", "collections.errors.limitReached"],
  ])("%s shows %s in the dialog and never saves", async (code, key) => {
    createMock.mockResolvedValue({ ok: false, code });
    await scan();

    fireEvent.click(passageWord(1));
    await chooseNewCollection();
    typeName("Travel");
    submitDialog(en["analysis.createAndSave"]!);

    const alert = await screen.findByRole("alert");
    expect(alert.textContent).toBe(en[key]);
    expect(screen.getByRole("dialog")).toBeTruthy();
    expect(saveWordsMock).not.toHaveBeenCalled();
    expect(createMock).toHaveBeenCalledTimes(1);
    expect(currentLabel()).toBe("My words (default)");
    expect(nameInput().value).toBe("Travel");
  });

  it("keeps the new collection selected, the selection and a retry path when the save fails", async () => {
    createMock.mockResolvedValue({ ok: true, collection: VERBS });
    saveWordsMock.mockResolvedValueOnce({ ok: false, code: "INTERNAL_ERROR" });
    await scan();

    fireEvent.click(passageWord(1));
    fireEvent.click(passageWord(2));
    await chooseNewCollection();
    typeName("Verbs");
    submitDialog(en["analysis.createAndSave"]!);

    await dialogClosed();

    expect(currentLabel()).toBe("Verbs");
    expect(countText()).toBe("2 words selected");
    expect(screen.getByRole("alert").textContent).toBe(en["analysis.errors.saveFailed"]);

    saveWordsMock.mockResolvedValueOnce({ ok: true, saved: [1, 2] });
    fireEvent.click(saveButton());

    await waitFor(() => expect(saveWordsMock).toHaveBeenCalledTimes(2));
    expect(saveWordsMock).toHaveBeenLastCalledWith(VERBS_ID, ANALYSIS_ID, [1, 2], RESULT.entries.length);
    expect(createMock).toHaveBeenCalledTimes(1);
    await waitFor(() => expect(barText()).toContain("Saved 2 words to Verbs."));
  });

  it("sends no request for an empty name and keeps the dialog open", async () => {
    await scan();

    fireEvent.click(passageWord(1));
    await chooseNewCollection();
    typeName("   ");
    submitDialog(en["analysis.createAndSave"]!);

    expect((await screen.findByRole("alert")).textContent).toBe(en["collections.name.errors.required"]);
    expect(createMock).not.toHaveBeenCalled();
    expect(saveWordsMock).not.toHaveBeenCalled();
    expect(screen.getByRole("dialog")).toBeTruthy();
  });

  it("restores the previous collection when the dialog is cancelled", async () => {
    await scan();

    chooseOption(collectionSelect(), "Travel");
    await chooseNewCollection();
    cancelDialog();
    await dialogClosed();

    expect(currentLabel()).toBe("Travel");
    expect(createMock).not.toHaveBeenCalled();
  });

  it("restores the previous collection when the dialog is dismissed with Escape", async () => {
    await scan();

    await chooseNewCollection();
    fireEvent.keyDown(screen.getByRole("dialog"), { key: "Escape", code: "Escape" });
    await dialogClosed();

    expect(currentLabel()).toBe("My words (default)");
    expect(createMock).not.toHaveBeenCalled();
    expect(saveWordsMock).not.toHaveBeenCalled();
  });
});

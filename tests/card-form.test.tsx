// @vitest-environment jsdom
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { NextIntlClientProvider } from "next-intl";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { flatten, loadCatalog } from "./helpers";
import {
  chooseOption,
  installSelectPolyfills,
  openSelect,
  optionLabels,
  selectedLabel,
} from "./helpers-select";
import { levelDisplay } from "@/features/analysis/levels";

const refresh = vi.fn();
const push = vi.fn();

vi.mock("next/navigation", () => ({
  useRouter: () => ({ refresh, push }),
}));
vi.mock("@/features/collections/collections-api", () => ({
  createCard: vi.fn(),
  updateCard: vi.fn(),
  deleteCard: vi.fn(),
}));

import { createCard, updateCard } from "@/features/collections/collections-api";
import type { Card } from "@/features/collections/types";
import { AddCardButton } from "@/features/collections/AddCardButton";
import { CardActions } from "@/features/collections/CardActions";
import { StatusLine, StatusProvider } from "@/features/collections/StatusContext";

const createMock = createCard as unknown as ReturnType<typeof vi.fn>;
const updateMock = updateCard as unknown as ReturnType<typeof vi.fn>;
const en = flatten(loadCatalog("en"));

beforeAll(() => {
  installSelectPolyfills();
});

afterEach(() => {
  cleanup();
  createMock.mockReset();
  updateMock.mockReset();
  refresh.mockReset();
  push.mockReset();
});

const savedCard = {
  id: "n1",
  word: "chợ",
  lemma: "chợ",
  pos: null,
  cefr: null,
  meaning: "market",
  phonetic: null,
  example: null,
  imageUrl: null,
  createdAt: "2026-11-01T10:00:00.000Z",
};

function renderAdd(targetLanguage: "vi" | "zh" = "vi", wordLevels?: boolean) {
  render(
    <NextIntlClientProvider locale="en" messages={loadCatalog("en")} timeZone="UTC">
      <StatusProvider>
        <AddCardButton
          collectionId="col1"
          locale="en"
          targetLanguage={targetLanguage}
          nativeLanguage="en"
          wordLevels={wordLevels}
        />
        <StatusLine />
        <ul>
          <li id="card-e1" tabIndex={-1}>
            existing row
          </li>
        </ul>
      </StatusProvider>
    </NextIntlClientProvider>,
  );
}

function openForm(targetLanguage: "vi" | "zh" = "vi", wordLevels?: boolean) {
  renderAdd(targetLanguage, wordLevels);
  fireEvent.click(screen.getByRole("button", { name: en["collections.cards.add"]! }));
}

const wordInput = () => screen.getByLabelText(en["collections.cards.form.word"]!) as HTMLInputElement;
const phoneticInput = () => screen.getByLabelText(/^Phonetic/) as HTMLInputElement;
const meaningInput = () => screen.getByLabelText(en["collections.cards.form.meaning"]!) as HTMLTextAreaElement;
const exampleInput = () => screen.getByLabelText(/^Example sentence/) as HTMLTextAreaElement;
const posSelect = () => screen.getByLabelText(en["collections.cards.form.pos"]!) as HTMLButtonElement;
const cefrSelect = () => screen.getByLabelText(en["collections.cards.form.cefr"]!) as HTMLButtonElement;

const UNSPECIFIED = en["collections.cards.form.unspecified"]!;
const POS_CODES = [
  "noun",
  "verb",
  "adjective",
  "adverb",
  "pronoun",
  "preposition",
  "conjunction",
  "determiner",
  "particle",
  "classifier",
  "interjection",
  "numeral",
  "other",
] as const;
const posName = (pos: string) => en[`analysis.posName.${pos}`]!;

function type(field: HTMLInputElement | HTMLTextAreaElement, value: string) {
  fireEvent.change(field, { target: { value } });
}

function submit(name = en["collections.cards.form.submitAdd"]!) {
  fireEvent.click(screen.getByRole("button", { name }));
}

describe("card form opens blank (COLL-04, D-09, D-01)", () => {
  it("shows one filled Add word button and opens a dialog titled Add a word", () => {
    openForm();

    expect(screen.getByRole("dialog", { name: en["collections.cards.form.addTitle"]! })).toBeTruthy();
  });

  it("opens with empty fields and both selects on Not specified", () => {
    openForm();

    expect(wordInput().value).toBe("");
    expect(phoneticInput().value).toBe("");
    expect(meaningInput().value).toBe("");
    expect(exampleInput().value).toBe("");
    expect(selectedLabel(posSelect())).toBe(UNSPECIFIED);
    expect(selectedLabel(cefrSelect())).toBe(UNSPECIFIED);
    expect(optionLabels(posSelect())[0]).toBe(UNSPECIFIED);
    expect(optionLabels(cefrSelect())[0]).toBe(UNSPECIFIED);
  });

  it("has no file or image input anywhere (D-01)", () => {
    openForm();

    const dialog = screen.getByRole("dialog");
    expect(dialog.querySelector('input[type="file"]')).toBeNull();
    expect(dialog.querySelector("img")).toBeNull();
    expect(dialog.textContent).not.toMatch(/image/i);
  });

  it("puts the target language on word, phonetic and example and the native language on the meaning", () => {
    openForm();

    expect(wordInput().getAttribute("lang")).toBe("vi");
    expect(phoneticInput().getAttribute("lang")).toBe("vi");
    expect(exampleInput().getAttribute("lang")).toBe("vi");
    expect(meaningInput().getAttribute("lang")).toBe("en");
  });

  it("lists the parts of speech and CEFR levels after Not specified", () => {
    openForm();

    expect(optionLabels(posSelect())).toEqual([UNSPECIFIED, ...POS_CODES.map(posName)]);
    expect(optionLabels(cefrSelect())).toEqual([UNSPECIFIED, "A1", "A2", "B1", "B2", "C1", "C2"]);
  });

  it("offers HSK 1 to HSK 7–9 after Not specified for a Chinese target (G-05-4)", () => {
    openForm("zh");

    expect(optionLabels(cefrSelect())).toEqual([
      UNSPECIFIED,
      "HSK 1",
      "HSK 2",
      "HSK 3",
      "HSK 4",
      "HSK 5",
      "HSK 6",
      "HSK 7–9",
    ]);
  });

  it("sends the chosen HSK level when creating a card for a Chinese target", async () => {
    createMock.mockResolvedValue({ ok: true, card: savedCard });
    openForm("zh");
    type(wordInput(), "市场");
    type(meaningInput(), "market");
    chooseOption(cefrSelect(), "HSK 3");
    submit();

    await waitFor(() => expect(createMock).toHaveBeenCalledTimes(1));
    expect(createMock.mock.calls[0]![1]).toMatchObject({ cefr: "hsk3" });
  });

  it("makes no request and fills nothing in on its own (D-09: no AI, no auto-fill)", () => {
    openForm();
    type(wordInput(), "chợ");

    expect(meaningInput().value).toBe("");
    expect(exampleInput().value).toBe("");
    expect(createMock).not.toHaveBeenCalled();
  });
});

describe("card form client validation (UI E7)", () => {
  it("shows both required errors, focuses Word and sends no request", async () => {
    openForm();
    submit();

    const alerts = screen.getAllByRole("alert").map((a) => a.textContent);
    expect(alerts).toEqual([
      en["collections.cards.form.errors.wordRequired"],
      en["collections.cards.form.errors.meaningRequired"],
    ]);
    expect(createMock).not.toHaveBeenCalled();
    expect(wordInput().getAttribute("aria-invalid")).toBe("true");
    expect(meaningInput().getAttribute("aria-invalid")).toBe("true");
    expect(wordInput().getAttribute("aria-describedby")).toBe(screen.getAllByRole("alert")[0]!.id);
    await waitFor(() => expect(document.activeElement).toBe(wordInput()));
  });

  it("treats whitespace-only Word and Meaning as empty", () => {
    openForm();
    type(wordInput(), "   ");
    type(meaningInput(), "  ");
    submit();

    expect(screen.getAllByRole("alert")).toHaveLength(2);
    expect(createMock).not.toHaveBeenCalled();
  });

  it("focuses Meaning when only the Meaning is missing", async () => {
    openForm();
    type(wordInput(), "chợ");
    submit();

    expect(screen.getAllByRole("alert")).toHaveLength(1);
    await waitFor(() => expect(document.activeElement).toBe(meaningInput()));
  });

  it("rejects a 101-character word with the too-long message and no request", () => {
    openForm();
    type(wordInput(), "a".repeat(101));
    type(meaningInput(), "market");
    submit();

    expect(screen.getByRole("alert").textContent).toBe("Use 100 characters or fewer.");
    expect(createMock).not.toHaveBeenCalled();
    expect(wordInput().value).toBe("a".repeat(101));
  });

  it("accepts exactly 100 characters in the word", async () => {
    createMock.mockResolvedValue({ ok: true, card: savedCard });
    openForm();
    type(wordInput(), "a".repeat(100));
    type(meaningInput(), "market");
    submit();

    await waitFor(() => expect(createMock).toHaveBeenCalledTimes(1));
  });

  it.each([
    ["phonetic", phoneticInput, 100],
    ["meaning", meaningInput, 300],
    ["example", exampleInput, 400],
  ] as const)("rejects an over-long %s with its limit", (_name, field, max) => {
    openForm();
    type(wordInput(), "chợ");
    type(meaningInput(), "market");
    type(field(), "x".repeat(max + 1));
    submit();

    expect(screen.getByRole("alert").textContent).toBe(`Use ${max} characters or fewer.`);
    expect(createMock).not.toHaveBeenCalled();
  });
});

describe("card form submit (COLL-04, D-11)", () => {
  it("sends trimmed values with blank optionals as null and no allowDuplicate, then refreshes and announces", async () => {
    createMock.mockResolvedValue({ ok: true, card: savedCard });
    openForm();
    type(wordInput(), "  chợ  ");
    type(meaningInput(), " market ");
    submit();

    await waitFor(() => expect(createMock).toHaveBeenCalledTimes(1));

    const [collectionId, body] = createMock.mock.calls[0]!;
    expect(collectionId).toBe("col1");
    expect(body).toEqual({
      word: "chợ",
      meaning: "market",
      phonetic: null,
      example: null,
      pos: null,
      cefr: null,
    });
    expect(Object.keys(body)).not.toContain("allowDuplicate");
    await waitFor(() => expect(refresh).toHaveBeenCalledTimes(1));
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    expect(screen.getByRole("status").textContent).toBe("Added “chợ”.");
  });

  it("sends the optional fields, part of speech and level when they are filled", async () => {
    createMock.mockResolvedValue({ ok: true, card: savedCard });
    openForm();
    type(wordInput(), "chợ");
    type(phoneticInput(), " /t͡ɕɤ̌ː/ ");
    type(meaningInput(), "market");
    type(exampleInput(), "Mẹ đi chợ.");
    chooseOption(posSelect(), posName("noun"));
    chooseOption(cefrSelect(), "A1");
    submit();

    await waitFor(() => expect(createMock).toHaveBeenCalledTimes(1));
    expect(createMock.mock.calls[0]![1]).toEqual({
      word: "chợ",
      meaning: "market",
      phonetic: "/t͡ɕɤ̌ː/",
      example: "Mẹ đi chợ.",
      pos: "noun",
      cefr: "A1",
    });
  });

  it("sends pos null when Noun is chosen and then Not specified is chosen again", async () => {
    createMock.mockResolvedValue({ ok: true, card: savedCard });
    openForm();
    type(wordInput(), "chợ");
    type(meaningInput(), "market");
    chooseOption(posSelect(), posName("noun"));
    expect(selectedLabel(posSelect())).toBe(posName("noun"));
    chooseOption(posSelect(), UNSPECIFIED);
    expect(selectedLabel(posSelect())).toBe(UNSPECIFIED);
    submit();

    await waitFor(() => expect(createMock).toHaveBeenCalledTimes(1));
    expect(createMock.mock.calls[0]![1]).toMatchObject({ pos: null, cefr: null });
  });

  it("closes the part-of-speech list on Escape without closing the dialog and keeps focus on the trigger", async () => {
    openForm();

    openSelect(posSelect());
    expect(screen.getByRole("listbox")).toBeTruthy();

    fireEvent.keyDown(screen.getByRole("listbox"), { key: "Escape" });

    await waitFor(() => expect(screen.queryByRole("listbox")).toBeNull());
    expect(screen.getByRole("dialog")).toBeTruthy();
    await waitFor(() => expect(document.activeElement).toBe(posSelect()));
  });

  it("renders no select element with a name, so the form submits no extra field", () => {
    openForm();

    const dialog = screen.getByRole("dialog");
    expect(dialog.querySelectorAll("select[name]").length).toBe(0);
  });

  it("returns focus to the Add word button after a save", async () => {
    createMock.mockResolvedValue({ ok: true, card: savedCard });
    openForm();
    type(wordInput(), "chợ");
    type(meaningInput(), "market");
    submit();

    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    await waitFor(() =>
      expect(document.activeElement).toBe(
        screen.getByRole("button", { name: en["collections.cards.add"]! }),
      ),
    );
  });

  it("closes without saving on Cancel and discards the typed text on the next open", () => {
    openForm();
    type(wordInput(), "chợ");
    const cancel = screen
      .getAllByRole("button", { name: en["collections.cancel"]! })
      .find((button) => button.textContent === en["collections.cancel"]!)!;
    fireEvent.click(cancel);

    expect(screen.queryByRole("dialog")).toBeNull();
    expect(createMock).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole("button", { name: en["collections.cards.add"]! }));
    expect(wordInput().value).toBe("");
  });

  it("shows Please wait on the submit while pending, disables the ways out and ignores Escape", async () => {
    createMock.mockReturnValue(new Promise(() => {}));
    openForm();
    type(wordInput(), "chợ");
    type(meaningInput(), "market");
    submit();

    const pendingSubmit = await screen.findByRole("button", { name: en["auth.pending"]! });
    expect((pendingSubmit as HTMLButtonElement).disabled).toBe(true);
    for (const button of screen.getAllByRole("button", { name: en["collections.cancel"]! })) {
      expect((button as HTMLButtonElement).disabled).toBe(true);
    }
    expect(wordInput().readOnly).toBe(true);
    expect(meaningInput().readOnly).toBe(true);
    expect(posSelect().disabled).toBe(true);
    expect(cefrSelect().disabled).toBe(true);

    fireEvent.keyDown(screen.getByRole("dialog"), { key: "Escape" });

    expect(screen.getByRole("dialog")).toBeTruthy();
  });
});

describe("card form server errors (UI E7)", () => {
  it("renders the invalid-input copy in a role=alert block and keeps the typed text", async () => {
    createMock.mockResolvedValue({ ok: false, code: "COLLECTION_INVALID_INPUT" });
    openForm();
    type(wordInput(), "chợ");
    type(meaningInput(), "market");
    submit();

    const alert = await screen.findByRole("alert");
    expect(alert.textContent).toBe(en["collections.cards.form.errors.invalid"]);
    expect(wordInput().value).toBe("chợ");
    expect(meaningInput().value).toBe("market");
    expect(screen.getByRole("dialog")).toBeTruthy();
    expect(refresh).not.toHaveBeenCalled();
  });

  it.each([
    ["CARD_LIMIT_REACHED", "collections.errors.cardLimitReached"],
    ["COLLECTION_NOT_FOUND", "collections.errors.notFound"],
    ["COLLECTION_RATE_LIMITED", "collections.errors.rateLimited"],
    ["NETWORK_ERROR", "collections.errors.network"],
    ["SECRET_DETAIL", "collections.errors.generic"],
  ])("maps %s to catalog copy only", async (code, key) => {
    createMock.mockResolvedValue({ ok: false, code });
    openForm();
    type(wordInput(), "chợ");
    type(meaningInput(), "market");
    submit();

    const alert = await screen.findByRole("alert");
    expect(alert.textContent).toBe(en[key]);
    expect(document.body.textContent).not.toContain("SECRET_DETAIL");
  });

  it("re-enables the form after a failure so the learner can retry", async () => {
    createMock.mockResolvedValue({ ok: false, code: "NETWORK_ERROR" });
    openForm();
    type(wordInput(), "chợ");
    type(meaningInput(), "market");
    submit();

    await screen.findByRole("alert");
    expect(wordInput().readOnly).toBe(false);
    expect((screen.getByRole("button", { name: en["collections.cards.form.submitAdd"]! }) as HTMLButtonElement).disabled).toBe(false);
  });
});

describe("duplicate warning (D-10, COLL-04 prohibition)", () => {
  const duplicate = {
    ok: false,
    code: "CARD_DUPLICATE",
    existing: { id: "e1", word: "chợ", meaning: "market" },
  };

  async function triggerWarning() {
    createMock.mockResolvedValueOnce(duplicate);
    openForm();
    type(wordInput(), "chợ");
    type(meaningInput(), "a market");
    submit();

    return screen.findByText(en["collections.cards.form.duplicateTitle"]!);
  }

  it("shows a neutral polite warning, not an alert, and saves nothing", async () => {
    const heading = await triggerWarning();

    expect(heading.closest('[role="alert"]')).toBeNull();
    expect(heading.closest('[aria-live="polite"]')).not.toBeNull();
    expect(screen.queryByRole("alert")).toBeNull();
    expect(refresh).not.toHaveBeenCalled();
    expect(screen.getByRole("dialog")).toBeTruthy();
    expect(screen.getByText("“chợ” already has a card here.", { exact: false })).toBeTruthy();
    expect(screen.getByText("Existing meaning: market")).toBeTruthy();
    expect(heading.closest('[aria-live="polite"]')!.className).not.toMatch(/destructive/);
  });

  it("omits the existing meaning line when the existing card has none", async () => {
    createMock.mockResolvedValueOnce({
      ...duplicate,
      existing: { id: "e1", word: "chợ", meaning: null },
    });
    openForm();
    type(wordInput(), "chợ");
    type(meaningInput(), "a market");
    submit();

    await screen.findByText(en["collections.cards.form.duplicateTitle"]!);
    expect(screen.queryByText(/Existing meaning/)).toBeNull();
  });

  it("links to the existing card with a real href", async () => {
    await triggerWarning();

    const link = screen.getByRole("link", { name: en["collections.cards.form.duplicateView"]! });
    expect(link.getAttribute("href")).toBe("/en/collections/col1#card-e1");
  });

  it("relabels the submit to Add anyway and resubmits with allowDuplicate true", async () => {
    await triggerWarning();
    createMock.mockResolvedValueOnce({ ok: true, card: savedCard });

    expect(screen.queryByRole("button", { name: en["collections.cards.form.submitAdd"]! })).toBeNull();
    submit(en["collections.cards.form.submitAddAnyway"]!);

    await waitFor(() => expect(createMock).toHaveBeenCalledTimes(2));
    expect(createMock.mock.calls[0]![1]).not.toHaveProperty("allowDuplicate");
    expect(createMock.mock.calls[1]![1]).toEqual({
      word: "chợ",
      meaning: "a market",
      phonetic: null,
      example: null,
      pos: null,
      cefr: null,
      allowDuplicate: true,
    });
    await waitFor(() => expect(refresh).toHaveBeenCalledTimes(1));
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    expect(screen.getByRole("status").textContent).toBe("Added “chợ”.");
  });

  it("keeps the warning and the relabel while the learner edits a field", async () => {
    await triggerWarning();

    type(meaningInput(), "a different meaning");

    expect(screen.getByText(en["collections.cards.form.duplicateTitle"]!)).toBeTruthy();
    expect(screen.getByRole("button", { name: en["collections.cards.form.submitAddAnyway"]! })).toBeTruthy();
  });

  it("disarms the warning when the word changes, so the next submit is checked again without allowDuplicate", async () => {
    await triggerWarning();

    type(wordInput(), "chợ búa");

    expect(screen.queryByText(en["collections.cards.form.duplicateTitle"]!)).toBeNull();
    expect(screen.queryByRole("button", { name: en["collections.cards.form.submitAddAnyway"]! })).toBeNull();

    createMock.mockResolvedValueOnce({ ok: true, card: savedCard });
    submit();

    await waitFor(() => expect(createMock).toHaveBeenCalledTimes(2));
    expect(createMock.mock.calls[1]![1]).toMatchObject({ word: "chợ búa" });
    expect(createMock.mock.calls[1]![1]).not.toHaveProperty("allowDuplicate");
  });

  it("disarms the warning when the part of speech changes", async () => {
    await triggerWarning();

    chooseOption(posSelect(), posName("noun"));

    expect(screen.queryByText(en["collections.cards.form.duplicateTitle"]!)).toBeNull();

    createMock.mockResolvedValueOnce({ ok: true, card: savedCard });
    submit();

    await waitFor(() => expect(createMock).toHaveBeenCalledTimes(2));
    expect(createMock.mock.calls[1]![1]).toMatchObject({ pos: "noun" });
    expect(createMock.mock.calls[1]![1]).not.toHaveProperty("allowDuplicate");
  });

  it("shows a fresh warning when the resubmit is a duplicate of another card", async () => {
    await triggerWarning();
    createMock.mockResolvedValueOnce({
      ok: false,
      code: "CARD_DUPLICATE",
      existing: { id: "e2", word: "chợ", meaning: "bazaar" },
    });
    submit(en["collections.cards.form.submitAddAnyway"]!);

    await screen.findByText("Existing meaning: bazaar");
    expect(screen.getByRole("link", { name: en["collections.cards.form.duplicateView"]! }).getAttribute("href")).toBe(
      "/en/collections/col1#card-e2",
    );
  });

  it("closes the dialog, scrolls to the existing card and focuses its row when View existing card is used", async () => {
    const scrollIntoView = vi.fn();
    Element.prototype.scrollIntoView = scrollIntoView;
    await triggerWarning();

    fireEvent.click(screen.getByRole("link", { name: en["collections.cards.form.duplicateView"]! }));

    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    await waitFor(() => expect(document.activeElement).toBe(document.getElementById("card-e1")));
    expect(scrollIntoView).toHaveBeenCalled();
    expect(createMock).toHaveBeenCalledTimes(1);
  });
});

const scannedCard = {
  id: "c1",
  word: "chợ",
  lemma: "chợ",
  pos: "noun" as const,
  cefr: "A1" as const,
  meaning: "market",
  phonetic: "/t͡ɕɤ̌ː/",
  example: "Mẹ đi chợ mỗi sáng.",
  imageUrl: null,
  createdAt: "2026-11-01T10:00:00.000Z",
};

const legacyCard = {
  ...scannedCard,
  id: "c2",
  word: "nông dân",
  lemma: "nông dân",
  pos: null,
  cefr: null,
  meaning: null,
  phonetic: null,
  example: null,
};

type EditableCard = Card;

function renderActions(
  card: EditableCard = scannedCard,
  targetLanguage: "vi" | "zh" = "vi",
  wordLevels?: boolean,
) {
  const tree = (current: typeof card) => (
    <NextIntlClientProvider locale="en" messages={loadCatalog("en")} timeZone="UTC">
      <StatusProvider>
        <h1 id="page-title" tabIndex={-1}>
          Travel
        </h1>
        <CardActions
          card={current}
          collectionId="col1"
          collectionDisplayName="Travel"
          locale="en"
          targetLanguage={targetLanguage}
          nativeLanguage="en"
          wordLevels={wordLevels}
        />
        <StatusLine />
      </StatusProvider>
    </NextIntlClientProvider>
  );
  const view = render(tree(card));

  return { ...view, rerenderWith: (next: typeof card) => view.rerender(tree(next)) };
}

const editButton = (word: string) =>
  screen.getByRole("button", { name: en["collections.cards.editLabel"]!.replace("{word}", word) });

function openEdit(
  card: EditableCard = scannedCard,
  targetLanguage: "vi" | "zh" = "vi",
  wordLevels?: boolean,
) {
  const view = renderActions(card, targetLanguage, wordLevels);
  fireEvent.click(editButton(card.word));

  return view;
}

describe("Edit control on a card row (COLL-05, D-08)", () => {
  it("shows a ghost Edit button with visible text and the word in its accessible name", () => {
    renderActions();

    const button = editButton("chợ");
    expect(button.textContent).toBe(en["collections.cards.edit"]);
    expect(button.getAttribute("data-variant")).toBe("ghost");
  });

  it("opens the same form titled Edit card with every field pre-filled", () => {
    openEdit();

    expect(screen.getByRole("dialog", { name: en["collections.cards.form.editTitle"]! })).toBeTruthy();
    expect(wordInput().value).toBe("chợ");
    expect(phoneticInput().value).toBe("/t͡ɕɤ̌ː/");
    expect(meaningInput().value).toBe("market");
    expect(exampleInput().value).toBe("Mẹ đi chợ mỗi sáng.");
    expect(selectedLabel(posSelect())).toBe(posName("noun"));
    expect(selectedLabel(cefrSelect())).toBe("A1");
    expect(screen.getByRole("button", { name: en["collections.cards.form.submitEdit"]! })).toBeTruthy();
  });

  it("pre-fills a legacy card with empty text fields and Not specified selects", () => {
    openEdit(legacyCard);

    expect(wordInput().value).toBe("nông dân");
    expect(phoneticInput().value).toBe("");
    expect(meaningInput().value).toBe("");
    expect(exampleInput().value).toBe("");
    expect(selectedLabel(posSelect())).toBe(UNSPECIFIED);
    expect(selectedLabel(cefrSelect())).toBe(UNSPECIFIED);
  });

  it("asks for the missing meaning of a legacy card and sends no request", async () => {
    openEdit(legacyCard);
    submit(en["collections.cards.form.submitEdit"]!);

    expect(screen.getByRole("alert").textContent).toBe(en["collections.cards.form.errors.meaningRequired"]);
    expect(updateMock).not.toHaveBeenCalled();
    await waitFor(() => expect(document.activeElement).toBe(meaningInput()));
  });

  it("saves through updateCard with all six fields, refreshes, announces and returns focus to Edit", async () => {
    updateMock.mockResolvedValue({ ok: true, card: scannedCard });
    openEdit();
    type(meaningInput(), "  the market  ");
    type(exampleInput(), "");
    chooseOption(posSelect(), UNSPECIFIED);
    submit(en["collections.cards.form.submitEdit"]!);

    await waitFor(() => expect(updateMock).toHaveBeenCalledTimes(1));
    expect(updateMock).toHaveBeenCalledWith("col1", "c1", {
      word: "chợ",
      meaning: "the market",
      phonetic: "/t͡ɕɤ̌ː/",
      example: null,
      pos: null,
      cefr: "A1",
    });
    expect(createMock).not.toHaveBeenCalled();
    expect(Object.keys(updateMock.mock.calls[0]![2])).not.toContain("allowDuplicate");
    await waitFor(() => expect(refresh).toHaveBeenCalledTimes(1));
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    expect(screen.getByRole("status").textContent).toBe("Saved changes to “chợ”.");
    await waitFor(() => expect(document.activeElement).toBe(editButton("chợ")));
  });

  it("keeps a legacy B1 on a Chinese card selected once after the HSK options and saves it unchanged", async () => {
    updateMock.mockResolvedValue({ ok: true, card: scannedCard });
    openEdit({ ...scannedCard, cefr: "B1" }, "zh");

    expect(selectedLabel(cefrSelect())).toBe("B1");
    expect(optionLabels(cefrSelect())).toEqual([
      UNSPECIFIED,
      ...["hsk1", "hsk2", "hsk3", "hsk4", "hsk5", "hsk6", "hsk7-9"].map((l) => levelDisplay(l)),
      "B1",
    ]);
    type(meaningInput(), "the market");
    submit(en["collections.cards.form.submitEdit"]!);

    await waitFor(() => expect(updateMock).toHaveBeenCalledTimes(1));
    expect(updateMock.mock.calls[0]![2]).toMatchObject({ meaning: "the market", cefr: "B1" });
  });

  it("keeps an HSK 2 value on a non-Chinese card selected once and saves it unchanged", async () => {
    updateMock.mockResolvedValue({ ok: true, card: scannedCard });
    openEdit({ ...scannedCard, cefr: "hsk2" }, "vi");

    expect(selectedLabel(cefrSelect())).toBe("HSK 2");
    expect(optionLabels(cefrSelect())).toEqual([UNSPECIFIED, "A1", "A2", "B1", "B2", "C1", "C2", "HSK 2"]);
    type(meaningInput(), "the market");
    submit(en["collections.cards.form.submitEdit"]!);

    await waitFor(() => expect(updateMock).toHaveBeenCalledTimes(1));
    expect(updateMock.mock.calls[0]![2]).toMatchObject({ cefr: "hsk2" });
  });

  it("re-opens with the card's own values after a cancelled edit", () => {
    openEdit();
    type(wordInput(), "changed");
    const cancel = screen
      .getAllByRole("button", { name: en["collections.cancel"]! })
      .find((button) => button.textContent === en["collections.cancel"]!)!;
    fireEvent.click(cancel);

    fireEvent.click(editButton("chợ"));

    expect(wordInput().value).toBe("chợ");
  });

  it("keeps typed text when the list refreshes behind the open form with a new card object", () => {
    const { rerenderWith } = openEdit();
    type(meaningInput(), "typed meaning");

    rerenderWith({ ...scannedCard });

    expect(meaningInput().value).toBe("typed meaning");
  });

  it("shows the duplicate warning on an edit, relabels to Save anyway and resubmits with allowDuplicate", async () => {
    updateMock.mockResolvedValueOnce({
      ok: false,
      code: "CARD_DUPLICATE",
      existing: { id: "e1", word: "chợ", meaning: "bazaar" },
    });
    openEdit();
    submit(en["collections.cards.form.submitEdit"]!);

    const heading = await screen.findByText(en["collections.cards.form.duplicateTitle"]!);
    expect(heading.closest('[role="alert"]')).toBeNull();
    expect(screen.getByText("Existing meaning: bazaar")).toBeTruthy();
    expect(refresh).not.toHaveBeenCalled();

    updateMock.mockResolvedValueOnce({ ok: true, card: scannedCard });
    submit(en["collections.cards.form.submitEditAnyway"]!);

    await waitFor(() => expect(updateMock).toHaveBeenCalledTimes(2));
    expect(updateMock.mock.calls[1]![2]).toMatchObject({ allowDuplicate: true, word: "chợ" });
    await waitFor(() => expect(refresh).toHaveBeenCalledTimes(1));
    expect(screen.getByRole("status").textContent).toBe("Saved changes to “chợ”.");
  });

  it("shows the already-removed copy, then refreshes the list and focuses the h1 once the form is dismissed", async () => {
    updateMock.mockResolvedValue({ ok: false, code: "CARD_NOT_FOUND" });
    openEdit();
    submit(en["collections.cards.form.submitEdit"]!);

    const alert = await screen.findByRole("alert");
    expect(alert.textContent).toBe(en["collections.errors.cardNotFound"]);
    expect(wordInput().value).toBe("chợ");
    // Refreshing now would drop the row hosting this dialog and swallow the message.
    expect(refresh).not.toHaveBeenCalled();

    fireEvent.keyDown(screen.getByRole("dialog"), { key: "Escape" });

    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    expect(refresh).toHaveBeenCalledTimes(1);
    await waitFor(() => expect(document.activeElement).toBe(document.getElementById("page-title")));
  });

  it("maps other edit failures to catalog copy and keeps the form open", async () => {
    updateMock.mockResolvedValue({ ok: false, code: "COLLECTION_INVALID_INPUT" });
    openEdit();
    submit(en["collections.cards.form.submitEdit"]!);

    const alert = await screen.findByRole("alert");
    expect(alert.textContent).toBe(en["collections.cards.form.errors.invalid"]);
    expect(refresh).not.toHaveBeenCalled();
    expect(screen.getByRole("dialog")).toBeTruthy();
  });
});

describe("card form with word levels off (G-05-12)", () => {
  const levelLabel = () => screen.queryByLabelText(en["collections.cards.form.cefr"]!);

  it("shows no Level field in the add form but keeps Part of speech", () => {
    openForm("vi", false);

    expect(levelLabel()).toBeNull();
    expect(screen.queryByText(en["collections.cards.form.cefr"]!)).toBeNull();
    expect(posSelect()).toBeTruthy();
  });

  it("sends cefr null when adding with levels off", async () => {
    createMock.mockResolvedValue({ ok: true, card: savedCard });
    openForm("vi", false);
    type(wordInput(), "chợ");
    type(meaningInput(), "market");
    submit();

    await waitFor(() => expect(createMock).toHaveBeenCalledTimes(1));
    expect(createMock.mock.calls[0]![1]).toMatchObject({ cefr: null });
  });

  it("shows no Level field in the edit form", () => {
    openEdit({ ...scannedCard, cefr: "B1" }, "vi", false);

    expect(levelLabel()).toBeNull();
    expect(selectedLabel(posSelect())).toBe(posName("noun"));
  });

  it.each([
    ["B1", "vi"],
    ["hsk3", "zh"],
    [null, "vi"],
  ] as const)(
    "sends the stored level %s back unchanged when an edit changes the meaning",
    async (stored, target) => {
      updateMock.mockResolvedValue({ ok: true, card: scannedCard });
      openEdit({ ...scannedCard, cefr: stored }, target, false);
      type(meaningInput(), "the market");
      submit(en["collections.cards.form.submitEdit"]!);

      await waitFor(() => expect(updateMock).toHaveBeenCalledTimes(1));
      expect(updateMock.mock.calls[0]![2]).toMatchObject({ meaning: "the market", cefr: stored });
    },
  );

  it("shows the Level field with levels on or with the prop omitted", () => {
    openForm("vi", true);
    expect(levelLabel()).toBeTruthy();
    cleanup();

    openForm("vi");
    expect(levelLabel()).toBeTruthy();
    cleanup();

    openEdit({ ...scannedCard, cefr: "B1" }, "vi", true);
    expect(selectedLabel(cefrSelect())).toBe("B1");
  });
});

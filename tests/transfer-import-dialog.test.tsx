// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import type { ReactElement } from "react";
import { NextIntlClientProvider } from "next-intl";
import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { flatten, loadCatalog } from "./helpers";

const refresh = vi.fn();

vi.mock("next/navigation", () => ({
  useRouter: () => ({ refresh, push: vi.fn() }),
}));
vi.mock("@/features/collections/transfer/transfer-api", () => ({
  previewImport: vi.fn(),
  confirmImport: vi.fn(),
  downloadTemplate: vi.fn(),
}));

import { StatusLine, StatusProvider } from "@/features/collections/StatusContext";
import { ImportButton } from "@/features/collections/transfer/ImportButton";
import {
  confirmImport,
  downloadTemplate,
  previewImport,
} from "@/features/collections/transfer/transfer-api";
import type { ImportReport, ImportResult } from "@/features/collections/transfer/transfer-api";

const previewMock = previewImport as unknown as ReturnType<typeof vi.fn>;
const confirmMock = confirmImport as unknown as ReturnType<typeof vi.fn>;
const templateMock = downloadTemplate as unknown as ReturnType<typeof vi.fn>;
const en = flatten(loadCatalog("en"));

afterEach(() => {
  cleanup();
  previewMock.mockReset();
  confirmMock.mockReset();
  templateMock.mockReset();
  refresh.mockReset();
});

const collections = [
  { id: "c-default", displayName: "My words", isDefault: true },
  { id: "c-travel", displayName: "Travel", isDefault: false },
];

function wrap(element: ReactElement) {
  return (
    <NextIntlClientProvider locale="en" messages={loadCatalog("en")} timeZone="UTC">
      {element}
    </NextIntlClientProvider>
  );
}

function mount() {
  render(
    wrap(
      <StatusProvider>
        <ImportButton collections={collections} targetLanguage="vi" />
        <StatusLine />
      </StatusProvider>,
    ),
  );
}

function openDialog() {
  mount();
  fireEvent.click(screen.getByRole("button", { name: en["collections.transfer.import.button"]! }));
}

const csv = (name = "words.csv", size?: number) => {
  const file = new File(["word\nxin chào"], name, { type: "text/csv" });

  if (size !== undefined) Object.defineProperty(file, "size", { value: size });

  return file;
};

/** The file input; its label reads "Choose file" or "Choose a different file" once a file is held. */
function fileInput() {
  return screen.getByLabelText(
    new RegExp(`^(${en["collections.transfer.import.fileButton"]}|${en["collections.transfer.import.fileButtonChange"]})$`),
  ) as HTMLInputElement;
}

function chooseFile(file: File) {
  fireEvent.change(fileInput(), { target: { files: [file] } });
}

/** The footer button with this text; the dialog's X shares the "Cancel" accessible name. */
function footerButton(name: string) {
  const match = screen.getAllByRole("button", { name }).find((button) => button.textContent === name);

  if (!match) throw new Error(`no footer button "${name}"`);

  return match as HTMLButtonElement;
}

const report: ImportReport = {
  summary: { total: 6, toAdd: 3, duplicates: 1, invalid: 1, overCapacity: 0 },
  lists: {
    toAdd: [
      { row: 2, word: "xin chào" },
      { row: 4, word: "cảm ơn" },
      { row: 6, word: "tạm biệt" },
    ],
    duplicates: [{ row: 3, word: "bạn", kind: "existing" }],
    invalid: [{ row: 5, field: "word", code: "REQUIRED" }],
    overCapacity: [],
  },
};

const result = (over: Partial<ImportResult> = {}): ImportResult => ({
  ...report,
  added: 3,
  collectionId: "c-default",
  ...over,
});

const PREVIEW = en["collections.transfer.import.preview"]!;

async function toPreview(over: Partial<ImportReport> = {}) {
  previewMock.mockResolvedValue({ ok: true, report: { ...report, ...over } });
  openDialog();
  chooseFile(csv());
  fireEvent.click(footerButton(PREVIEW));
  await screen.findByText(en["collections.transfer.import.previewDescription"]!);
}

describe("import dialog: existing collection (D-13, D-16)", () => {
  it("opens from the Import button with a disabled Preview until a file is chosen", () => {
    openDialog();

    expect(screen.getByRole("dialog", { name: en["collections.transfer.import.title"]! })).toBeTruthy();
    expect(footerButton(PREVIEW).disabled).toBe(true);
    expect(screen.getByText(en["collections.transfer.import.fileNone"]!)).toBeTruthy();
    expect(screen.getByRole("radio", { name: en["collections.transfer.import.targetExisting"]! })).toBeTruthy();

    chooseFile(csv());

    expect(screen.getByText("words.csv")).toBeTruthy();
    expect(footerButton(PREVIEW).disabled).toBe(false);
  });

  it("preselects the default collection and previews with that File and target", async () => {
    previewMock.mockResolvedValue({ ok: true, report });
    openDialog();
    const file = csv();

    expect(screen.getByRole("combobox", { name: en["collections.transfer.import.collectionLabel"]! }).textContent).toBe(
      "My words (default)",
    );

    chooseFile(file);
    fireEvent.click(footerButton(PREVIEW));

    await screen.findByText(en["collections.transfer.import.previewDescription"]!);

    expect(previewMock).toHaveBeenCalledTimes(1);
    expect(previewMock).toHaveBeenCalledWith(file, { kind: "existing", collectionId: "c-default" });
  });

  it("shows the counts, the context lines and the invalid row with its localized reason", async () => {
    await toPreview();

    expect(screen.getByText("3 cards will be added")).toBeTruthy();
    expect(screen.getByText("1 duplicate will be skipped")).toBeTruthy();
    expect(screen.getByText("1 row has a problem and will be skipped")).toBeTruthy();
    expect(screen.getByText("Adding to My words")).toBeTruthy();
    expect(screen.getByText("Row 5")).toBeTruthy();
    expect(screen.getByText("Word: This value is required.")).toBeTruthy();
    // Problems first: the invalid list is open, the duplicates and rows to add start collapsed.
    const open = (heading: string) =>
      screen.getByText(heading).closest("details")!.hasAttribute("open");

    expect(open("Rows with problems (1)")).toBe(true);
    expect(open("Duplicates (1)")).toBe(false);
    expect(open("Cards to add (3)")).toBe(false);
  });

  it("puts the row words in the target language", async () => {
    await toPreview();

    expect(screen.getByText("xin chào").getAttribute("lang")).toBe("vi");
  });

  it("says how many more rows exist beyond the entries shown", async () => {
    await toPreview({
      summary: { ...report.summary, toAdd: 53 },
    });

    expect(screen.getByText("and 50 more")).toBeTruthy();
  });

  it("confirms with the same File and target, shows the actual numbers, and refreshes on Close", async () => {
    await toPreview();
    const file = previewMock.mock.calls[0]![0] as File;
    confirmMock.mockResolvedValue({ ok: true, result: result() });

    fireEvent.click(footerButton("Add 3 cards"));

    await screen.findByText("Added 3 cards to My words.");

    expect(confirmMock).toHaveBeenCalledWith(file, { kind: "existing", collectionId: "c-default" });
    expect(screen.getByText("1 duplicate skipped")).toBeTruthy();
    expect(screen.getByText("1 row with a problem skipped")).toBeTruthy();
    expect(refresh).not.toHaveBeenCalled();

    fireEvent.click(footerButton(en["collections.transfer.import.close"]!));

    await waitFor(() => expect(refresh).toHaveBeenCalledTimes(1));
    expect(screen.getByRole("status").textContent).toBe("Added 3 cards to My words.");
  });

  it("returns focus to the Import button when the dialog closes from the done step", async () => {
    await toPreview();
    confirmMock.mockResolvedValue({ ok: true, result: result() });
    fireEvent.click(footerButton("Add 3 cards"));
    await screen.findByText("Added 3 cards to My words.");

    fireEvent.click(footerButton(en["collections.transfer.import.close"]!));

    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    expect(document.activeElement).toBe(
      screen.getByRole("button", { name: en["collections.transfer.import.button"]! }),
    );
  });

  it("returns focus to the Import button when the learner cancels at the choose step", async () => {
    openDialog();

    fireEvent.click(footerButton(en["collections.cancel"]!));

    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    expect(document.activeElement).toBe(
      screen.getByRole("button", { name: en["collections.transfer.import.button"]! }),
    );
  });

  it("reads 0 added as a normal result with its own copy", async () => {
    await toPreview();
    confirmMock.mockResolvedValue({ ok: true, result: result({ added: 0 }) });

    fireEvent.click(footerButton("Add 3 cards"));

    await screen.findByText("No new cards were added to My words.");
  });

  it("never confirms when the learner cancels at the preview", async () => {
    await toPreview();

    fireEvent.click(footerButton(en["collections.cancel"]!));

    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    expect(confirmMock).not.toHaveBeenCalled();
    expect(refresh).not.toHaveBeenCalled();
  });

  it("closes on Escape at the choose step without sending anything", async () => {
    openDialog();
    chooseFile(csv());

    fireEvent.keyDown(screen.getByRole("dialog"), { key: "Escape" });

    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    expect(previewMock).not.toHaveBeenCalled();
    expect(confirmMock).not.toHaveBeenCalled();
  });

  it("disables Confirm and says so when there is nothing to add", async () => {
    await toPreview({
      summary: { total: 1, toAdd: 0, duplicates: 1, invalid: 0, overCapacity: 0 },
      lists: { toAdd: [], duplicates: [{ row: 2, word: "bạn", kind: "file" }], invalid: [], overCapacity: [] },
    });

    expect(screen.getByText(en["collections.transfer.import.nothingToAdd"]!)).toBeTruthy();
    expect((screen.getByRole("button", { name: "Add 0 cards" }) as HTMLButtonElement).disabled).toBe(true);
    expect(screen.getByText("No cards to add")).toBeTruthy();
    expect(screen.getByText("repeated in the file")).toBeTruthy();
  });

  it("returns to the choose step with the same file kept on Back", async () => {
    await toPreview();

    fireEvent.click(footerButton(en["collections.transfer.import.back"]!));

    expect(await screen.findByText("words.csv")).toBeTruthy();
    expect(screen.getByText(en["collections.transfer.import.description"]!)).toBeTruthy();
    expect(footerButton(PREVIEW).disabled).toBe(false);
  });

  it("blocks every way out while a request is pending", async () => {
    let finish: (value: unknown) => void = () => {};

    previewMock.mockReturnValue(new Promise((resolve) => (finish = resolve)));
    openDialog();
    chooseFile(csv());
    fireEvent.click(footerButton(PREVIEW));

    const pendingButton = await screen.findByRole("button", {
      name: en["collections.transfer.import.previewing"]!,
    });

    expect((pendingButton as HTMLButtonElement).disabled).toBe(true);
    expect(footerButton(en["collections.cancel"]!).disabled).toBe(true);
    fireEvent.keyDown(screen.getByRole("dialog"), { key: "Escape" });
    expect(screen.getByRole("dialog")).toBeTruthy();

    await act(async () => finish({ ok: true, report }));
    await screen.findByText(en["collections.transfer.import.previewDescription"]!);
  });

  it("shows a failed confirm as an alert and keeps the preview so the learner can retry", async () => {
    await toPreview();
    confirmMock.mockResolvedValue({ ok: false, code: "NETWORK_ERROR" });

    fireEvent.click(footerButton("Add 3 cards"));

    const alert = await screen.findByRole("alert");

    expect(alert.textContent).toBe(en["collections.errors.network"]);
    expect(within(screen.getByRole("dialog")).getByText("Adding to My words")).toBeTruthy();
    expect((screen.getByRole("button", { name: "Add 3 cards" }) as HTMLButtonElement).disabled).toBe(false);
  });
});

const TARGET_NEW = en["collections.transfer.import.targetNew"]!;

function chooseNewCollection() {
  fireEvent.click(screen.getByRole("radio", { name: TARGET_NEW }));
}

function nameField() {
  return screen.getByLabelText(en["collections.transfer.import.newNameLabel"]!) as HTMLInputElement;
}

function typeName(value: string) {
  fireEvent.change(nameField(), { target: { value } });
}

describe("import dialog: new collection target (D-14)", () => {
  it("offers a name field with a counter, and keeps Preview disabled while the trimmed name is empty", () => {
    openDialog();
    chooseFile(csv());
    chooseNewCollection();

    expect(screen.getByText("0 / 50")).toBeTruthy();
    expect(screen.queryByRole("combobox")).toBeNull();
    expect(footerButton(PREVIEW).disabled).toBe(true);

    typeName("   ");
    expect(footerButton(PREVIEW).disabled).toBe(true);

    typeName("Fruit");
    expect(screen.getByText("5 / 50")).toBeTruthy();
    expect(footerButton(PREVIEW).disabled).toBe(false);
  });

  it("previews with the trimmed name, then confirms and names the new collection in the result", async () => {
    previewMock.mockResolvedValue({ ok: true, report });
    openDialog();
    const file = csv();

    chooseFile(file);
    chooseNewCollection();
    typeName("  Fruit  ");
    fireEvent.click(footerButton(PREVIEW));

    await screen.findByText(en["collections.transfer.import.previewDescription"]!);

    expect(previewMock).toHaveBeenCalledWith(file, { kind: "new", name: "Fruit" });
    expect(screen.getByText("New collection: Fruit")).toBeTruthy();

    confirmMock.mockResolvedValue({ ok: true, result: result({ collectionId: "c-new" }) });
    fireEvent.click(footerButton("Add 3 cards"));

    await screen.findByText("Added 3 cards to Fruit.");
    expect(confirmMock).toHaveBeenCalledWith(file, { kind: "new", name: "Fruit" });
  });

  it("refuses a name over 50 characters in the browser and sends nothing", async () => {
    openDialog();
    chooseFile(csv());
    chooseNewCollection();
    typeName("x".repeat(51));
    fireEvent.click(footerButton(PREVIEW));

    const alert = await screen.findByRole("alert");

    expect(alert.textContent).toBe(en["collections.name.errors.tooLong"]);
    expect(nameField().getAttribute("aria-invalid")).toBe("true");
    expect(nameField().getAttribute("aria-describedby")).toBe(alert.id);
    await waitFor(() => expect(document.activeElement).toBe(nameField()));
    expect(previewMock).not.toHaveBeenCalled();
  });

  it.each([
    ["COLLECTION_NAME_TAKEN", "collections.errors.nameTaken"],
    ["COLLECTION_LIMIT_REACHED", "collections.errors.limitReached"],
    ["COLLECTION_INVALID_INPUT", "collections.errors.nameInvalid"],
  ])("shows %s under the name field and keeps the typed name", async (code, key) => {
    previewMock.mockResolvedValue({ ok: false, code });
    openDialog();
    chooseFile(csv());
    chooseNewCollection();
    typeName("Travel");
    fireEvent.click(footerButton(PREVIEW));

    const alert = await screen.findByRole("alert");

    expect(alert.textContent).toBe(en[key]);
    expect(nameField().value).toBe("Travel");
    expect(nameField().getAttribute("aria-describedby")).toBe(alert.id);
    expect(screen.queryByText(en["collections.transfer.import.previewDescription"]!)).toBeNull();
  });

  it("keeps the typed name when the learner switches to an existing collection and back", () => {
    openDialog();
    chooseNewCollection();
    typeName("Fruit");
    fireEvent.click(screen.getByRole("radio", { name: en["collections.transfer.import.targetExisting"]! }));

    expect(screen.getByRole("combobox")).toBeTruthy();
    expect(screen.queryByLabelText(en["collections.transfer.import.newNameLabel"]!)).toBeNull();

    chooseNewCollection();

    expect(nameField().value).toBe("Fruit");
  });
});

describe("import dialog: browser pre-checks (D-10)", () => {
  it("refuses a file over 2 MB and sends nothing", async () => {
    openDialog();
    chooseFile(csv("big.csv", 2_097_153));
    fireEvent.click(footerButton(PREVIEW));

    const alert = await screen.findByRole("alert");

    expect(alert.textContent).toBe(en["collections.transfer.errors.fileTooLarge"]);
    expect(fileInput().getAttribute("aria-invalid")).toBe("true");
    await waitFor(() => expect(document.activeElement).toBe(fileInput()));
    expect(previewMock).not.toHaveBeenCalled();
    expect(confirmMock).not.toHaveBeenCalled();
  });

  it("accepts a file of exactly 2 MB", async () => {
    previewMock.mockResolvedValue({ ok: true, report });
    openDialog();
    chooseFile(csv("limit.csv", 2_097_152));
    fireEvent.click(footerButton(PREVIEW));

    await screen.findByText(en["collections.transfer.import.previewDescription"]!);
    expect(previewMock).toHaveBeenCalledTimes(1);
  });

  it("refuses a file that is not .csv or .xlsx and sends nothing", async () => {
    openDialog();
    chooseFile(csv("words.txt"));
    fireEvent.click(footerButton(PREVIEW));

    const alert = await screen.findByRole("alert");

    expect(alert.textContent).toBe(en["collections.transfer.errors.fileInvalid"]);
    expect(previewMock).not.toHaveBeenCalled();
  });

  it("accepts an upper-case .XLSX name", async () => {
    previewMock.mockResolvedValue({ ok: true, report });
    openDialog();
    chooseFile(csv("WORDS.XLSX"));
    fireEvent.click(footerButton(PREVIEW));

    await screen.findByText(en["collections.transfer.import.previewDescription"]!);
  });

  it("clears the file error when another file is chosen", async () => {
    openDialog();
    chooseFile(csv("words.txt"));
    fireEvent.click(footerButton(PREVIEW));
    await screen.findByRole("alert");

    chooseFile(csv("words.csv"));

    expect(screen.queryByRole("alert")).toBeNull();
  });
});

describe("import dialog: server refusals (D-18)", () => {
  it.each([
    ["IMPORT_TOO_MANY_ROWS", "collections.transfer.errors.tooManyRows"],
    ["IMPORT_ENCODING_UNSUPPORTED", "collections.transfer.errors.encoding"],
    ["IMPORT_MISSING_WORD_COLUMN", "collections.transfer.errors.missingWordColumn"],
    ["IMPORT_FILE_INVALID", "collections.transfer.errors.fileInvalid"],
    ["IMPORT_RATE_LIMITED", "collections.transfer.errors.importRateLimited"],
    ["NETWORK_ERROR", "collections.errors.network"],
    ["INTERNAL_ERROR", "collections.transfer.errors.importFailed"],
    ["COLLECTION_NOT_FOUND", "collections.errors.notFound"],
  ])("shows %s as its own catalog copy and never server text", async (code, key) => {
    previewMock.mockResolvedValue({ ok: false, code, message: "server words that must not show" });
    openDialog();
    chooseFile(csv());
    fireEvent.click(footerButton(PREVIEW));

    const alert = await screen.findByRole("alert");

    expect(alert.textContent).toBe(en[key]);
    expect(screen.queryByText(/server words/)).toBeNull();
    // The choose step stays, with the file kept.
    expect(screen.getByText("words.csv")).toBeTruthy();
    expect(footerButton(PREVIEW).disabled).toBe(false);
  });
});

describe("import dialog: template (D-09, XFER-05)", () => {
  it("names all seven columns, word required and the rest optional", () => {
    openDialog();

    const dialog = screen.getByRole("dialog");
    const codes = [...dialog.querySelectorAll("code")].map((code) => code.textContent);

    expect(codes).toEqual(["word", "lemma", "phonetic", "pos", "level", "meaning", "example"]);
    expect(within(dialog).getByText(en["collections.transfer.import.columnsRequired"]!)).toBeTruthy();
    expect(within(dialog).getByText(en["collections.transfer.import.columnsOptional"]!)).toBeTruthy();
  });

  it.each([
    ["csv", "Download CSV template", "Your CSV template is downloading."],
    ["xlsx", "Download Excel template", "Your XLSX template is downloading."],
  ])("downloads the %s template and confirms it in the dialog", async (format, label, done) => {
    templateMock.mockResolvedValue({ ok: true });
    openDialog();

    fireEvent.click(screen.getByRole("button", { name: label }));

    expect(await screen.findByText(done)).toBeTruthy();
    expect(templateMock).toHaveBeenCalledWith(format);
  });

  it("shows a failed template download under the buttons and clears it at the next attempt", async () => {
    templateMock.mockResolvedValueOnce({ ok: false, code: "EXPORT_RATE_LIMITED" });
    templateMock.mockResolvedValueOnce({ ok: true });
    openDialog();

    fireEvent.click(screen.getByRole("button", { name: "Download CSV template" }));

    const alert = await screen.findByRole("alert");

    expect(alert.textContent).toBe(en["collections.transfer.errors.exportRateLimited"]);

    fireEvent.click(screen.getByRole("button", { name: "Download CSV template" }));

    await screen.findByText("Your CSV template is downloading.");
    expect(screen.queryByRole("alert")).toBeNull();
  });

  it("does not touch the chosen file or send an import request", async () => {
    templateMock.mockResolvedValue({ ok: true });
    openDialog();
    chooseFile(csv());

    fireEvent.click(screen.getByRole("button", { name: "Download Excel template" }));
    await screen.findByText("Your XLSX template is downloading.");

    expect(screen.getByText("words.csv")).toBeTruthy();
    expect(previewMock).not.toHaveBeenCalled();
  });
});

describe("import dialog: focus after a failure (WR-03, UI-5)", () => {
  it("focuses the file input only once it is enabled again", async () => {
    const original = HTMLElement.prototype.focus;
    const disabledAtFocus: boolean[] = [];
    const spy = vi.spyOn(HTMLElement.prototype, "focus").mockImplementation(function (
      this: HTMLElement,
      ...args: Parameters<HTMLElement["focus"]>
    ) {
      if (this instanceof HTMLInputElement && this.type === "file") disabledAtFocus.push(this.disabled);

      return original.apply(this, args);
    });

    try {
      previewMock.mockResolvedValue({ ok: false, code: "IMPORT_FILE_INVALID" });
      openDialog();
      chooseFile(csv());
      disabledAtFocus.length = 0;
      fireEvent.click(footerButton(PREVIEW));

      await screen.findByRole("alert");
      await waitFor(() => expect(document.activeElement).toBe(fileInput()));

      expect(disabledAtFocus.length).toBeGreaterThan(0);
      expect(disabledAtFocus).not.toContain(true);
    } finally {
      spy.mockRestore();
    }
  });

  it("puts focus back on the control that had it when a preview fails with a form alert", async () => {
    let finish: (value: unknown) => void = () => {};

    previewMock.mockReturnValue(new Promise((resolve) => (finish = resolve)));
    openDialog();
    chooseFile(csv());

    const radio = screen.getByRole("radio", {
      name: en["collections.transfer.import.targetExisting"]!,
    });

    radio.focus();
    expect(document.activeElement).toBe(radio);
    fireEvent.click(footerButton(PREVIEW));
    await screen.findByRole("button", { name: en["collections.transfer.import.previewing"]! });
    // A browser drops focus from a control inside a fieldset that becomes disabled; jsdom does not.
    (document.activeElement as HTMLElement).blur();
    expect(document.activeElement).not.toBe(radio);

    await act(async () => finish({ ok: false, code: "IMPORT_RATE_LIMITED" }));

    expect((await screen.findByRole("alert")).textContent).toBe(
      en["collections.transfer.errors.importRateLimited"],
    );
    await waitFor(() => expect(document.activeElement).toBe(radio));
  });

  it("puts focus back on the Add button when a confirm fails, so a retry is one key away", async () => {
    await toPreview();

    let finish: (value: unknown) => void = () => {};
    const add = footerButton("Add 3 cards");

    confirmMock.mockReturnValue(new Promise((resolve) => (finish = resolve)));
    add.focus();
    expect(document.activeElement).toBe(add);
    fireEvent.click(add);
    await screen.findByRole("button", { name: en["collections.transfer.import.confirming"]! });
    (document.activeElement as HTMLElement).blur();

    await act(async () => finish({ ok: false, code: "NETWORK_ERROR" }));

    await screen.findByRole("alert");
    expect(add.disabled).toBe(false);
    await waitFor(() => expect(document.activeElement).toBe(add));
  });

  it("still sends a client name refusal to the name input", async () => {
    openDialog();
    chooseFile(csv());
    chooseNewCollection();
    typeName("x".repeat(51));
    fireEvent.click(footerButton(PREVIEW));

    await screen.findByRole("alert");
    await waitFor(() => expect(document.activeElement).toBe(nameField()));
  });
});

describe("import dialog: why Preview is blocked (UI-3)", () => {
  const FILE_REQUIRED = en["collections.transfer.errors.fileRequired"]!;
  const NAME_REQUIRED = en["collections.name.errors.required"]!;

  it("states the missing file, points Preview at the sentence, and drops it once a file is held", () => {
    openDialog();

    const hint = screen.getByText(FILE_REQUIRED);

    expect(hint.className).toContain("text-muted-foreground");
    expect(hint.id).not.toBe("");
    expect(footerButton(PREVIEW).getAttribute("aria-describedby")).toBe(hint.id);

    chooseFile(csv());

    expect(screen.queryByText(FILE_REQUIRED)).toBeNull();
    expect(footerButton(PREVIEW).hasAttribute("aria-describedby")).toBe(false);
  });

  it("states the missing name for a new collection and drops it once a name is typed", () => {
    openDialog();
    chooseFile(csv());
    chooseNewCollection();

    const hint = screen.getByText(NAME_REQUIRED);

    expect(footerButton(PREVIEW).getAttribute("aria-describedby")).toBe(hint.id);

    typeName("Fruit");

    expect(screen.queryByText(NAME_REQUIRED)).toBeNull();
    expect(footerButton(PREVIEW).hasAttribute("aria-describedby")).toBe(false);
  });

  it("never repeats a sentence that is already shown as the field error", async () => {
    openDialog();

    fireEvent.submit(screen.getByRole("dialog").querySelector("form")!);

    const alert = await screen.findByRole("alert");

    expect(alert.textContent).toBe(FILE_REQUIRED);
    expect(screen.getAllByText(FILE_REQUIRED)).toHaveLength(1);
    expect(footerButton(PREVIEW).hasAttribute("aria-describedby")).toBe(false);
  });
});

describe("import dialog: preview summary spacing (UI-4)", () => {
  it("offsets the summary icon with mt-1", async () => {
    await toPreview();

    const icon = screen.getByText("3 cards will be added").closest("p")!.querySelector("span[aria-hidden]")!;

    expect(icon.classList.contains("mt-1")).toBe(true);
    expect(icon.classList.contains("mt-0.5")).toBe(false);
  });
});

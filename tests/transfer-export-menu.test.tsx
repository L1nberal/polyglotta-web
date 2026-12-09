// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { installMotionStubs } from "./helpers-motion";
import { flatten, loadCatalog } from "./helpers";

installMotionStubs();

const downloadExport = vi.fn();

vi.mock("@/features/collections/transfer/transfer-api", () => ({
  downloadExport: (...args: unknown[]) => downloadExport(...args),
}));

const { ExportMenu, MENU_FORMATS } = await import("@/features/collections/transfer/ExportMenu");
const { exportErrorKey } = await import("@/features/collections/transfer/transfer-errors");
const { StatusLine, StatusProvider } = await import("@/features/collections/StatusContext");

const en = loadCatalog("en");
const COLLECTION_ID = "22222222-2222-4222-8222-222222222222";

beforeEach(() => {
  downloadExport.mockReset();
  downloadExport.mockResolvedValue({ ok: true });
});

afterEach(() => {
  cleanup();
});

function renderMenu(cardCount = 3) {
  return render(
    <NextIntlClientProvider locale="en" messages={en} timeZone="UTC">
      <StatusProvider>
        <ExportMenu collectionId={COLLECTION_ID} displayName="Travel" cardCount={cardCount} />
        <StatusLine />
      </StatusProvider>
    </NextIntlClientProvider>,
  );
}

async function openMenu(name = "Export Travel") {
  const trigger = screen.getByRole("button", { name });

  await act(async () => {
    fireEvent.keyDown(trigger, { key: "Enter" });
  });

  return trigger;
}

describe("ExportMenu", () => {
  it("lists the four formats in order", async () => {
    renderMenu();
    await openMenu();

    const items = await screen.findAllByRole("menuitem");

    expect(MENU_FORMATS).toEqual(["csv", "xlsx", "pdf", "apkg"]);
    expect(items.map((item) => item.textContent)).toEqual([
      "CSV (spreadsheet text)",
      "Excel workbook (.xlsx)",
      "PDF word list",
      "Anki deck (.apkg)",
    ]);
  });

  it.each([
    ["CSV (spreadsheet text)", "csv", "CSV"],
    ["Excel workbook (.xlsx)", "xlsx", "XLSX"],
    ["PDF word list", "pdf", "PDF"],
    ["Anki deck (.apkg)", "apkg", "APKG"],
  ])("downloads %s as %s and announces it", async (label, format, shown) => {
    renderMenu();
    await openMenu();

    await act(async () => {
      fireEvent.click(await screen.findByRole("menuitem", { name: label }));
    });

    expect(downloadExport).toHaveBeenCalledTimes(1);
    expect(downloadExport).toHaveBeenCalledWith(COLLECTION_ID, format);
    expect(screen.getByRole("status").textContent).toBe(`Your ${shown} file is downloading.`);
    expect(screen.queryByRole("alert")).toBeNull();
  });

  it("shows the pending label and disables the items while the file is prepared", async () => {
    let finish: (outcome: { ok: true }) => void = () => {};

    downloadExport.mockReturnValue(
      new Promise((resolve) => {
        finish = resolve;
      }),
    );
    renderMenu();
    await openMenu();

    await act(async () => {
      fireEvent.click(await screen.findByRole("menuitem", { name: "PDF word list" }));
    });

    // The visible text is the accessible name while pending: no static label hides it (UI-1).
    const busy = screen.getByRole("button", { name: "Preparing your file…" });

    expect(busy.textContent).toBe("Preparing your file…");
    expect(busy.getAttribute("aria-busy")).toBe("true");
    expect(screen.queryByRole("button", { name: "Export Travel" })).toBeNull();

    await openMenu("Preparing your file…");

    for (const item of await screen.findAllByRole("menuitem")) {
      expect(item.getAttribute("aria-disabled")).toBe("true");
    }

    await act(async () => {
      fireEvent.keyDown(screen.getByRole("menu"), { key: "Escape" });
      finish({ ok: true });
    });

    expect(screen.getByRole("button", { name: "Export Travel" }).textContent).toBe("Export");
  });

  it("shows the localized alert for a failed export and clears it at the next attempt", async () => {
    downloadExport.mockResolvedValueOnce({ ok: false, code: "EXPORT_BUSY" });
    renderMenu();
    await openMenu();

    await act(async () => {
      fireEvent.click(await screen.findByRole("menuitem", { name: "CSV (spreadsheet text)" }));
    });

    expect(screen.getByRole("alert").textContent).toBe(
      "The server is busy making another file. Try again in a few seconds.",
    );
    expect(screen.getByRole("status").textContent).toBe("");

    await openMenu();
    await act(async () => {
      fireEvent.click(await screen.findByRole("menuitem", { name: "CSV (spreadsheet text)" }));
    });

    expect(screen.queryByRole("alert")).toBeNull();
    expect(screen.getByRole("status").textContent).toBe("Your CSV file is downloading.");
  });

  it("keeps the trigger focusable and described by the hint at 0 cards, and never opens the menu", async () => {
    renderMenu(0);

    const trigger = screen.getByRole("button", { name: "Export Travel" });
    const hint = screen.getByText("Add cards to this collection to export it.");

    expect(trigger.hasAttribute("disabled")).toBe(false);
    expect(trigger.getAttribute("aria-disabled")).toBe("true");
    expect(trigger.getAttribute("aria-describedby")).toBe(hint.id);

    trigger.focus();
    expect(document.activeElement).toBe(trigger);

    await act(async () => {
      fireEvent.keyDown(trigger, { key: "Enter" });
      fireEvent.keyDown(trigger, { key: "ArrowDown" });
      fireEvent.keyDown(trigger, { key: " " });
      fireEvent.pointerDown(trigger, { button: 0, ctrlKey: false });
    });

    expect(screen.queryByRole("menu")).toBeNull();
    expect(downloadExport).not.toHaveBeenCalled();
  });

  it("shows no hint when the collection has cards", () => {
    renderMenu(1);

    expect(screen.queryByText("Add cards to this collection to export it.")).toBeNull();

    const trigger = screen.getByRole("button", { name: "Export Travel" });

    expect(trigger.hasAttribute("disabled")).toBe(false);
    expect(trigger.hasAttribute("aria-disabled")).toBe(false);
    expect(trigger.hasAttribute("aria-describedby")).toBe(false);
  });
});

describe("exportErrorKey", () => {
  it("maps every export code to a catalog key that exists", () => {
    const keys = flatten((en as { collections: Record<string, never> }).collections);
    const codes = [
      "EXPORT_RATE_LIMITED",
      "EXPORT_BUSY",
      "COLLECTION_NOT_FOUND",
      "NETWORK_ERROR",
      "EXPORT_INVALID_FORMAT",
      "INTERNAL_ERROR",
      "SOMETHING_ELSE",
    ];

    for (const code of codes) {
      expect(keys[exportErrorKey(code)], code).toBeTruthy();
    }

    expect(exportErrorKey("EXPORT_RATE_LIMITED")).toBe("transfer.errors.exportRateLimited");
    expect(exportErrorKey("EXPORT_BUSY")).toBe("transfer.errors.exportBusy");
    expect(exportErrorKey("COLLECTION_NOT_FOUND")).toBe("errors.notFound");
    expect(exportErrorKey("NETWORK_ERROR")).toBe("errors.network");
    expect(exportErrorKey("anything")).toBe("transfer.errors.exportFailed");
  });
});

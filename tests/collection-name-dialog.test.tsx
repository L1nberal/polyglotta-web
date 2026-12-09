// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { NextIntlClientProvider } from "next-intl";
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { flatten, loadCatalog } from "./helpers";

const refresh = vi.fn();
const push = vi.fn();

vi.mock("next/navigation", () => ({
  useRouter: () => ({ refresh, push }),
}));
vi.mock("@/features/collections/collections-api", () => ({
  createCollection: vi.fn(),
  renameCollection: vi.fn(),
  deleteCollection: vi.fn(),
}));

import { createCollection, renameCollection } from "@/features/collections/collections-api";
import { CollectionActions } from "@/features/collections/CollectionActions";
import { NewCollectionButton } from "@/features/collections/NewCollectionButton";

const createMock = createCollection as unknown as ReturnType<typeof vi.fn>;
const renameMock = renameCollection as unknown as ReturnType<typeof vi.fn>;
const en = flatten(loadCatalog("en"));

afterEach(() => {
  cleanup();
  createMock.mockReset();
  renameMock.mockReset();
  refresh.mockReset();
  push.mockReset();
});

function wrap(element: React.ReactElement) {
  return (
    <NextIntlClientProvider locale="en" messages={loadCatalog("en")} timeZone="UTC">
      {element}
    </NextIntlClientProvider>
  );
}

function openCreate() {
  render(wrap(<NewCollectionButton />));
  fireEvent.click(screen.getByRole("button", { name: en["collections.new"]! }));
}

function submit() {
  fireEvent.click(screen.getByRole("button", { name: en["collections.name.create"]! }));
}

function nameInput() {
  return screen.getByLabelText(en["collections.name.label"]!) as HTMLInputElement;
}

function type(value: string) {
  fireEvent.change(nameInput(), { target: { value } });
}

const created = {
  ok: true,
  collection: {
    id: "n1",
    name: "Travel",
    isDefault: false,
    cardCount: 0,
    createdAt: "2026-11-01T10:00:00.000Z",
    updatedAt: "2026-11-01T10:00:00.000Z",
  },
};

describe("create collection dialog (COLL-01)", () => {
  it("opens a dialog titled New collection with the name field and counter", () => {
    openCreate();

    expect(screen.getByRole("dialog", { name: en["collections.name.createTitle"]! })).toBeTruthy();
    expect(nameInput().getAttribute("maxlength")).toBeNull();
    expect(screen.getByText("0 / 50")).toBeTruthy();
  });

  it("shows the required error with no request for a whitespace-only name and focuses the input", () => {
    openCreate();
    type("   ");
    submit();

    const alert = screen.getByRole("alert");
    expect(alert.textContent).toBe(en["collections.name.errors.required"]);
    expect(createMock).not.toHaveBeenCalled();
    expect(nameInput().getAttribute("aria-invalid")).toBe("true");
    expect(nameInput().getAttribute("aria-describedby")).toBe(alert.id);
    expect(document.activeElement).toBe(nameInput());
  });

  it("shows the too-long error with no request for a 51-character name and keeps the text", () => {
    openCreate();
    type("x".repeat(51));
    submit();

    expect(screen.getByRole("alert").textContent).toBe(en["collections.name.errors.tooLong"]);
    expect(createMock).not.toHaveBeenCalled();
    expect(nameInput().value).toBe("x".repeat(51));
  });

  it("turns the counter destructive only above 50 characters", () => {
    openCreate();

    type("x".repeat(50));
    expect(screen.getByText("50 / 50").className).not.toContain("text-destructive");

    type("x".repeat(51));
    expect(screen.getByText("51 / 50").className).toContain("text-destructive");
  });

  it("trims the name, sends it, refreshes the page and closes the dialog", async () => {
    createMock.mockResolvedValue(created);
    openCreate();
    type("  Travel ");
    submit();

    await waitFor(() => expect(refresh).toHaveBeenCalledTimes(1));
    expect(createMock).toHaveBeenCalledWith("Travel");
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
  });

  it.each([
    ["COLLECTION_NAME_TAKEN", "collections.errors.nameTaken"],
    ["COLLECTION_LIMIT_REACHED", "collections.errors.limitReached"],
    ["NETWORK_ERROR", "collections.errors.network"],
    ["COLLECTION_RATE_LIMITED", "collections.errors.rateLimited"],
    ["COLLECTION_INVALID_INPUT", "collections.errors.nameInvalid"],
    ["SOMETHING_ELSE", "collections.errors.generic"],
  ])("maps %s to catalog copy as an alert, keeps the typed name and does not refresh", async (code, key) => {
    createMock.mockResolvedValue({ ok: false, code });
    openCreate();
    type("Travel");
    submit();

    const alert = await screen.findByRole("alert");
    expect(alert.textContent).toBe(en[key]);
    expect(nameInput().value).toBe("Travel");
    expect(screen.getByRole("dialog")).toBeTruthy();
    expect(refresh).not.toHaveBeenCalled();
    expect(document.activeElement).toBe(nameInput());
  });

  it("never renders raw server text", async () => {
    createMock.mockResolvedValue({ ok: false, code: "SECRET_DETAIL" });
    openCreate();
    type("Travel");
    submit();

    await screen.findByRole("alert");
    expect(document.body.textContent).not.toContain("SECRET_DETAIL");
  });

  it("while pending: submit reads Please wait and is disabled, Cancel is disabled, input is read-only and Escape does not close", async () => {
    let resolve: (value: unknown) => void = () => {};
    createMock.mockReturnValue(new Promise((r) => (resolve = r)));
    openCreate();
    type("Travel");
    submit();

    const pending = await screen.findByRole("button", { name: en["auth.pending"]! });
    expect((pending as HTMLButtonElement).disabled).toBe(true);
    for (const button of screen.getAllByRole("button", { name: en["collections.cancel"]! })) {
      expect((button as HTMLButtonElement).disabled).toBe(true);
    }
    expect(nameInput().readOnly).toBe(true);

    fireEvent.keyDown(screen.getByRole("dialog"), { key: "Escape" });
    expect(screen.getByRole("dialog")).toBeTruthy();

    await act(async () => {
      resolve({ ok: false, code: "NETWORK_ERROR" });
    });
    expect((screen.getByRole("button", { name: en["collections.name.create"]! }) as HTMLButtonElement).disabled).toBe(false);
  });

  it("Cancel closes the dialog without a request", async () => {
    openCreate();
    const cancel = screen
      .getAllByRole("button", { name: en["collections.cancel"]! })
      .find((button) => button.textContent === en["collections.cancel"]!)!;
    fireEvent.click(cancel);

    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    expect(createMock).not.toHaveBeenCalled();
  });

  it("ignores a second submit while the first is in flight", async () => {
    let resolve: (value: unknown) => void = () => {};
    createMock.mockReturnValue(new Promise((r) => (resolve = r)));
    openCreate();
    type("Travel");
    fireEvent.submit(nameInput().closest("form")!);
    fireEvent.submit(nameInput().closest("form")!);

    expect(createMock).toHaveBeenCalledTimes(1);
    await act(async () => {
      resolve(created);
    });
  });
});

describe("rename collection dialog (D-02)", () => {
  function renderActions(over: { name: string | null; isDefault: boolean } = { name: "Travel", isDefault: false }) {
    render(
      wrap(
        <CollectionActions
          collection={{ id: "c1", name: over.name, isDefault: over.isDefault, cardCount: 3 }}
          displayName={over.name ?? en["collections.defaultName"]!}
          locale="en"
        />,
      ),
    );
  }

  it("shows a Rename button whose accessible name carries the collection name", () => {
    renderActions();

    const button = screen.getByRole("button", { name: "Rename Travel" });
    expect(button.textContent).toContain("Rename");
  });

  it("opens pre-filled with the stored name", () => {
    renderActions();
    fireEvent.click(screen.getByRole("button", { name: "Rename Travel" }));

    expect(screen.getByRole("dialog", { name: en["collections.name.renameTitle"]! })).toBeTruthy();
    expect(nameInput().value).toBe("Travel");
    expect(screen.getByRole("button", { name: en["collections.name.save"]! })).toBeTruthy();
  });

  it("pre-fills the localized default name for the default collection with a null name", () => {
    renderActions({ name: null, isDefault: true });
    fireEvent.click(screen.getByRole("button", { name: "Rename My words" }));

    expect(nameInput().value).toBe("My words");
  });

  it("sends the trimmed new name with the collection id, refreshes and closes", async () => {
    renameMock.mockResolvedValue(created);
    renderActions();
    fireEvent.click(screen.getByRole("button", { name: "Rename Travel" }));
    type("  Food ");
    fireEvent.click(screen.getByRole("button", { name: en["collections.name.save"]! }));

    await waitFor(() => expect(refresh).toHaveBeenCalledTimes(1));
    expect(renameMock).toHaveBeenCalledWith("c1", "Food");
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
  });

  it("closes without a request when the default collection is saved unchanged, so its localized name is not frozen", async () => {
    renderActions({ name: null, isDefault: true });
    fireEvent.click(screen.getByRole("button", { name: "Rename My words" }));
    expect(nameInput().value).toBe("My words");

    fireEvent.click(screen.getByRole("button", { name: en["collections.name.save"]! }));

    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    expect(renameMock).not.toHaveBeenCalled();
    expect(refresh).not.toHaveBeenCalled();
  });

  it("treats a named collection saved with only surrounding spaces added as unchanged", async () => {
    renderActions();
    fireEvent.click(screen.getByRole("button", { name: "Rename Travel" }));
    type("  Travel ");
    fireEvent.click(screen.getByRole("button", { name: en["collections.name.save"]! }));

    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    expect(renameMock).not.toHaveBeenCalled();
  });

  it("still sends a rename of the default collection once the name is changed", async () => {
    renameMock.mockResolvedValue(created);
    renderActions({ name: null, isDefault: true });
    fireEvent.click(screen.getByRole("button", { name: "Rename My words" }));
    type("Daily");
    fireEvent.click(screen.getByRole("button", { name: en["collections.name.save"]! }));

    await waitFor(() => expect(renameMock).toHaveBeenCalledWith("c1", "Daily"));
  });

  it.each([
    ["COLLECTION_NAME_TAKEN", "collections.errors.nameTaken"],
    ["COLLECTION_NOT_FOUND", "collections.errors.notFound"],
  ])("shows %s inside the dialog and keeps the typed name", async (code, key) => {
    renameMock.mockResolvedValue({ ok: false, code });
    renderActions();
    fireEvent.click(screen.getByRole("button", { name: "Rename Travel" }));
    type("Food");
    fireEvent.click(screen.getByRole("button", { name: en["collections.name.save"]! }));

    const alert = await screen.findByRole("alert");
    expect(alert.textContent).toBe(en[key]);
    expect(nameInput().value).toBe("Food");
    expect(refresh).not.toHaveBeenCalled();
  });
});

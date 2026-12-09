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

import { deleteCollection } from "@/features/collections/collections-api";
import { CollectionActions } from "@/features/collections/CollectionActions";
import {
  FOCUS_TITLE_KEY,
  FocusTitleOnArrival,
  StatusLine,
  StatusProvider,
} from "@/features/collections/StatusContext";

const deleteMock = deleteCollection as unknown as ReturnType<typeof vi.fn>;
const en = flatten(loadCatalog("en"));

afterEach(() => {
  cleanup();
  deleteMock.mockReset();
  refresh.mockReset();
  push.mockReset();
  window.sessionStorage.clear();
});

type Props = {
  name?: string | null;
  isDefault?: boolean;
  cardCount?: number;
  afterDelete?: "refresh" | "leave";
};

function renderActions({
  name = "Travel",
  isDefault = false,
  cardCount = 3,
  afterDelete = "refresh",
}: Props = {}) {
  return render(
    <NextIntlClientProvider locale="en" messages={loadCatalog("en")} timeZone="UTC">
      <StatusProvider>
        <h1 id="page-title" tabIndex={-1}>
          Collections
        </h1>
        <StatusLine />
        <CollectionActions
          collection={{ id: "c1", name, isDefault, cardCount }}
          displayName={name ?? en["collections.defaultName"]!}
          locale="en"
          afterDelete={afterDelete}
        />
      </StatusProvider>
    </NextIntlClientProvider>,
  );
}

function openDelete(label = "Delete Travel") {
  fireEvent.click(screen.getByRole("button", { name: label }));
}

const confirmName = en["collections.deleteCollection.confirm"]!;
const keepName = en["collections.deleteCollection.keep"]!;

describe("Delete control visibility (D-02)", () => {
  it("renders no Delete control for the default collection, Rename only", () => {
    renderActions({ name: null, isDefault: true });

    expect(screen.queryByRole("button", { name: /^Delete/ })).toBeNull();
    expect(screen.getByRole("button", { name: "Rename My words" })).toBeTruthy();
  });

  it("renders a ghost Delete with the collection name in its accessible name for a non-default collection", () => {
    renderActions();

    const button = screen.getByRole("button", { name: "Delete Travel" });
    expect(button.textContent).toContain("Delete");
  });
});

describe("Delete confirmation dialog (D-03)", () => {
  it("is titled with the collection name and focuses the Keep button first", () => {
    renderActions();
    openDelete();

    expect(screen.getByRole("alertdialog", { name: "Delete Travel?" })).toBeTruthy();
    expect(document.activeElement).toBe(screen.getByRole("button", { name: keepName }));
  });

  it("lists Keep before the destructive confirm in DOM order, the confirm filled bg-destructive with white text", () => {
    renderActions();
    openDelete();

    const keep = screen.getByRole("button", { name: keepName });
    const confirm = screen.getByRole("button", { name: confirmName });

    expect(keep.compareDocumentPosition(confirm) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(confirm.className).toContain("bg-destructive");
    expect(confirm.className).toContain("text-white");
  });

  it.each([
    [0, "This empty collection will be deleted permanently."],
    [1, "This permanently deletes the collection and its 1 card. You can't undo this."],
    [5, "This permanently deletes the collection and its 5 cards. You can't undo this."],
  ])("states the exact card count in the body for %i cards", (cardCount, body) => {
    renderActions({ cardCount });
    openDelete();

    expect(screen.getByRole("alertdialog").textContent).toContain(body);
  });

  it("deletes nothing when Keep is chosen", async () => {
    renderActions();
    openDelete();
    fireEvent.click(screen.getByRole("button", { name: keepName }));

    await waitFor(() => expect(screen.queryByRole("alertdialog")).toBeNull());
    expect(deleteMock).not.toHaveBeenCalled();
  });

  it("while pending: confirm reads Please wait and is disabled, Keep is disabled and Escape does nothing", async () => {
    let resolve: (value: unknown) => void = () => {};
    deleteMock.mockReturnValue(new Promise((r) => (resolve = r)));
    renderActions();
    openDelete();
    fireEvent.click(screen.getByRole("button", { name: confirmName }));

    const pending = await screen.findByRole("button", { name: en["auth.pending"]! });
    expect((pending as HTMLButtonElement).disabled).toBe(true);
    expect((screen.getByRole("button", { name: keepName }) as HTMLButtonElement).disabled).toBe(true);

    fireEvent.keyDown(screen.getByRole("alertdialog"), { key: "Escape" });
    expect(screen.getByRole("alertdialog")).toBeTruthy();
    expect(deleteMock).toHaveBeenCalledTimes(1);

    await act(async () => {
      resolve({ ok: false, code: "NETWORK_ERROR" });
    });
  });
});

describe("Delete from the grid (afterDelete refresh)", () => {
  it("calls the API, refreshes, announces the deletion, closes and moves focus to the h1", async () => {
    deleteMock.mockResolvedValue({ ok: true, deletedCards: 3 });
    renderActions();
    openDelete();
    fireEvent.click(screen.getByRole("button", { name: confirmName }));

    await waitFor(() => expect(refresh).toHaveBeenCalledTimes(1));
    expect(deleteMock).toHaveBeenCalledWith("c1");
    await waitFor(() => expect(screen.queryByRole("alertdialog")).toBeNull());
    expect(screen.getByRole("status").textContent).toBe("Deleted collection “Travel”.");
    await waitFor(() => expect(document.activeElement).toBe(screen.getByRole("heading", { level: 1 })));
    expect(push).not.toHaveBeenCalled();
  });

  it("keeps the status line mounted and empty before any deletion", () => {
    renderActions();

    expect(screen.getByRole("status").textContent).toBe("");
  });

  it.each([
    ["COLLECTION_DEFAULT_PROTECTED", "collections.errors.defaultProtected"],
    ["COLLECTION_RATE_LIMITED", "collections.errors.rateLimited"],
    ["NETWORK_ERROR", "collections.errors.network"],
    ["SOMETHING_ELSE", "collections.errors.generic"],
  ])("shows %s as an alert inside the dialog and keeps it open", async (code, key) => {
    deleteMock.mockResolvedValue({ ok: false, code });
    renderActions();
    openDelete();
    fireEvent.click(screen.getByRole("button", { name: confirmName }));

    const alert = await screen.findByRole("alert");
    expect(alert.textContent).toBe(en[key]);
    expect(screen.getByRole("alertdialog")).toBeTruthy();
    expect(screen.getByRole("alertdialog").contains(alert)).toBe(true);
    expect(refresh).not.toHaveBeenCalled();
    // The modal hides the page behind it from the accessibility tree.
    expect(screen.getByRole("status", { hidden: true }).textContent).toBe("");
    expect((screen.getByRole("button", { name: confirmName }) as HTMLButtonElement).disabled).toBe(false);
  });

  it("keeps the dialog and its alert on COLLECTION_NOT_FOUND, refreshing only when Keep closes it", async () => {
    deleteMock.mockResolvedValue({ ok: false, code: "COLLECTION_NOT_FOUND" });
    renderActions();
    openDelete();
    fireEvent.click(screen.getByRole("button", { name: confirmName }));

    const alert = await screen.findByRole("alert");
    expect(alert.textContent).toBe(en["collections.errors.notFound"]);
    expect(screen.getByRole("alertdialog")).toBeTruthy();
    // A refresh now would remove the tile that hosts this dialog and swallow the message.
    expect(refresh).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole("button", { name: keepName }));
    await waitFor(() => expect(screen.queryByRole("alertdialog")).toBeNull());
    expect(refresh).toHaveBeenCalledTimes(1);
    await waitFor(() => expect(document.activeElement).toBe(screen.getByRole("heading", { level: 1 })));
  });

  it("never renders raw server text", async () => {
    deleteMock.mockResolvedValue({ ok: false, code: "SECRET_DETAIL" });
    renderActions();
    openDelete();
    fireEvent.click(screen.getByRole("button", { name: confirmName }));

    await screen.findByRole("alert");
    expect(document.body.textContent).not.toContain("SECRET_DETAIL");
  });
});

describe("Delete from the detail page (afterDelete leave)", () => {
  it("sets the one-shot focus flag and navigates to the localized collections grid", async () => {
    deleteMock.mockResolvedValue({ ok: true, deletedCards: 3 });
    renderActions({ afterDelete: "leave" });
    openDelete();
    fireEvent.click(screen.getByRole("button", { name: confirmName }));

    await waitFor(() => expect(push).toHaveBeenCalledWith("/en/collections"));
    expect(window.sessionStorage.getItem(FOCUS_TITLE_KEY)).not.toBeNull();
    expect(refresh).not.toHaveBeenCalled();
  });
});

describe("Collection already gone on the detail page", () => {
  it("leaves for the grid with the focus flag when Keep closes the not-found dialog", async () => {
    deleteMock.mockResolvedValue({ ok: false, code: "COLLECTION_NOT_FOUND" });
    renderActions({ afterDelete: "leave" });
    openDelete();
    fireEvent.click(screen.getByRole("button", { name: confirmName }));

    await screen.findByRole("alert");
    expect(push).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole("button", { name: keepName }));
    await waitFor(() => expect(push).toHaveBeenCalledWith("/en/collections"));
    expect(window.sessionStorage.getItem(FOCUS_TITLE_KEY)).not.toBeNull();
  });
});

describe("FocusTitleOnArrival", () => {
  function renderArrival() {
    return render(
      <>
        <h1 id="page-title" tabIndex={-1}>
          Collections
        </h1>
        <FocusTitleOnArrival />
      </>,
    );
  }

  it("focuses the h1 when the flag is set and clears the flag", () => {
    window.sessionStorage.setItem(FOCUS_TITLE_KEY, "1");
    renderArrival();

    expect(document.activeElement).toBe(screen.getByRole("heading", { level: 1 }));
    expect(window.sessionStorage.getItem(FOCUS_TITLE_KEY)).toBeNull();
  });

  it("leaves focus alone when no flag is set", () => {
    renderArrival();

    expect(document.activeElement).toBe(document.body);
  });
});

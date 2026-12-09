// @vitest-environment jsdom
import { useState } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { NextIntlClientProvider } from "next-intl";
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { flatten, loadCatalog } from "./helpers";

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

import { deleteCard } from "@/features/collections/collections-api";
import { CardActions } from "@/features/collections/CardActions";
import { CardList } from "@/features/collections/CardList";
import { StatusLine, StatusProvider } from "@/features/collections/StatusContext";
import type { Card } from "@/features/collections/types";

const deleteMock = deleteCard as unknown as ReturnType<typeof vi.fn>;
const en = flatten(loadCatalog("en"));

function makeCard(id: string, word: string): Card {
  return {
    id,
    word,
    lemma: word,
    pos: null,
    cefr: null,
    meaning: "meaning",
    phonetic: null,
    example: null,
    imageUrl: null,
    createdAt: "2026-11-01T10:00:00.000Z",
  };
}

const THREE = [makeCard("c1", "chợ"), makeCard("c2", "nông dân"), makeCard("c3", "cá")];

/** What the server would send after the refresh: the list without a card. */
let removeCard: (id: string) => void = () => {};
/** The card the next refresh drops from the list. */
let pendingRemoval = "";

function Harness({ initial, collectionDisplayName }: { initial: Card[]; collectionDisplayName: string }) {
  const [cards, setCards] = useState(initial);
  removeCard = (id) => setCards((current) => current.filter((card) => card.id !== id));

  return (
    <StatusProvider>
      <h1 id="page-title" tabIndex={-1}>
        Travel
      </h1>
      <StatusLine />
      <CardList
        cards={cards}
        label="Cards"
        renderActions={(card) => (
          <CardActions
            card={card}
            collectionId="col1"
            collectionDisplayName={collectionDisplayName}
            locale="en"
            targetLanguage="vi"
            nativeLanguage="en"
          />
        )}
        renderCard={(card, actions) => (
          <div>
            <span>{card.word}</span>
            {actions}
          </div>
        )}
      />
    </StatusProvider>
  );
}

function renderList(initial: Card[] = THREE, collectionDisplayName = "Travel") {
  return render(
    <NextIntlClientProvider locale="en" messages={loadCatalog("en")} timeZone="UTC">
      <Harness initial={initial} collectionDisplayName={collectionDisplayName} />
    </NextIntlClientProvider>,
  );
}

beforeEach(() => {
  // The server answers later, with the deleted card gone from the list.
  refresh.mockImplementation(() => {
    setTimeout(() => act(() => removeCard(pendingRemoval)), 0);
  });
});

afterEach(() => {
  cleanup();
  deleteMock.mockReset();
  refresh.mockReset();
  push.mockReset();
});

const deleteButton = (word: string) =>
  screen.getByRole("button", { name: en["collections.cards.deleteLabel"]!.replace("{word}", word) });
const confirmName = en["collections.cards.deleteConfirm"]!;
const keepName = en["collections.cards.deleteKeep"]!;

function openDelete(word: string) {
  fireEvent.click(deleteButton(word));
}

function confirm() {
  fireEvent.click(screen.getByRole("button", { name: confirmName }));
}

describe("Delete control on a card row (COLL-05, D-11)", () => {
  it("shows a ghost Delete with the word in its accessible name next to Edit on every row", () => {
    renderList();

    for (const card of THREE) {
      const button = deleteButton(card.word);
      expect(button.textContent).toBe(en["collections.delete"]);
      expect(button.getAttribute("data-variant")).toBe("ghost");
      expect(screen.getByRole("button", { name: `Edit ${card.word}` })).toBeTruthy();
    }
  });

  it("keeps the Delete control neutral, not destructive-colored", () => {
    renderList();

    // (The base button classes carry aria-invalid:* destructive styles; those are not the control's color.)
    expect(deleteButton("chợ").className).not.toMatch(/(^|\s)(text|bg)-destructive/);
  });
});

describe("Delete confirmation (D-11, T-03-26)", () => {
  it("names the word and the collection and focuses Keep card first", () => {
    renderList();
    openDelete("nông dân");

    const dialog = screen.getByRole("alertdialog", { name: "Delete “nông dân”?" });
    expect(dialog.textContent).toContain(
      "This card will be removed from Travel permanently. You can't undo this.",
    );
    expect(document.activeElement).toBe(screen.getByRole("button", { name: keepName }));
  });

  it("names the localized default collection when the stored name is null", () => {
    renderList(THREE, en["collections.defaultName"]!);
    openDelete("chợ");

    expect(screen.getByRole("alertdialog").textContent).toContain("removed from My words permanently");
  });

  it("lists Keep card before the filled destructive Delete card", () => {
    renderList();
    openDelete("chợ");

    const keep = screen.getByRole("button", { name: keepName });
    const confirmButton = screen.getByRole("button", { name: confirmName });

    expect(keep.compareDocumentPosition(confirmButton) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(confirmButton.className).toContain("bg-destructive");
    expect(confirmButton.className).toContain("text-white");
  });

  it("deletes nothing when Keep card is chosen and returns focus to that row's Delete", async () => {
    renderList();
    openDelete("nông dân");
    fireEvent.click(screen.getByRole("button", { name: keepName }));

    await waitFor(() => expect(screen.queryByRole("alertdialog")).toBeNull());
    expect(deleteMock).not.toHaveBeenCalled();
    expect(refresh).not.toHaveBeenCalled();
    await waitFor(() => expect(document.activeElement).toBe(deleteButton("nông dân")));
  });

  it("while pending: Delete card reads Please wait and is disabled, Keep card is disabled and Escape is ignored", async () => {
    let resolve: (value: unknown) => void = () => {};
    deleteMock.mockReturnValue(new Promise((r) => (resolve = r)));
    renderList();
    openDelete("chợ");
    confirm();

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

describe("Delete success: refresh, announcement and focus hand-off (COLL-05)", () => {
  async function deleteAndSettle(word: string, id: string) {
    deleteMock.mockResolvedValue({ ok: true });
    pendingRemoval = id;
    renderList(currentCards);
    openDelete(word);
    confirm();

    await waitFor(() => expect(deleteMock).toHaveBeenCalledWith("col1", id));
    await waitFor(() => expect(refresh).toHaveBeenCalledTimes(1));
    await waitFor(() => expect(document.getElementById(`card-${id}`)).toBeNull());
  }

  let currentCards = THREE;

  it("closes the dialog, announces the deletion and focuses the card that took the deleted card's place", async () => {
    currentCards = THREE;
    await deleteAndSettle("nông dân", "c2");

    expect(screen.queryByRole("alertdialog")).toBeNull();
    expect(screen.getByRole("status").textContent).toBe("Deleted “nông dân”.");
    await waitFor(() => expect(document.activeElement).toBe(document.getElementById("card-c3")));
  });

  it("focuses the card that followed when the first card is deleted", async () => {
    currentCards = THREE;
    await deleteAndSettle("chợ", "c1");

    await waitFor(() => expect(document.activeElement).toBe(document.getElementById("card-c2")));
  });

  it("focuses the previous card when the last card is deleted", async () => {
    currentCards = THREE;
    await deleteAndSettle("cá", "c3");

    await waitFor(() => expect(document.activeElement).toBe(document.getElementById("card-c2")));
  });

  it("focuses the h1 when the only card is deleted", async () => {
    currentCards = [makeCard("c1", "chợ")];
    await deleteAndSettle("chợ", "c1");

    await waitFor(() => expect(document.activeElement).toBe(document.getElementById("page-title")));
  });

  it("does not move focus before the refreshed list has dropped the card", async () => {
    deleteMock.mockResolvedValue({ ok: true });
    refresh.mockImplementation(() => {});
    renderList();
    openDelete("nông dân");
    confirm();

    await waitFor(() => expect(refresh).toHaveBeenCalledTimes(1));
    await waitFor(() => expect(screen.queryByRole("alertdialog")).toBeNull());
    expect(document.activeElement).not.toBe(document.getElementById("card-c3"));

    await act(async () => removeCard("c2"));

    await waitFor(() => expect(document.activeElement).toBe(document.getElementById("card-c3")));
  });
});

describe("Delete failures stay in the dialog (UI E4)", () => {
  it.each([
    ["COLLECTION_NOT_FOUND", "collections.errors.notFound"],
    ["COLLECTION_RATE_LIMITED", "collections.errors.rateLimited"],
    ["NETWORK_ERROR", "collections.errors.network"],
    ["SECRET_DETAIL", "collections.errors.generic"],
  ])("shows %s as an alert inside the dialog, keeps it open and re-enables both buttons", async (code, key) => {
    deleteMock.mockResolvedValue({ ok: false, code });
    renderList();
    openDelete("chợ");
    confirm();

    const alert = await screen.findByRole("alert");
    expect(alert.textContent).toBe(en[key]);
    expect(screen.getByRole("alertdialog").contains(alert)).toBe(true);
    expect(document.body.textContent).not.toContain("SECRET_DETAIL");
    expect((screen.getByRole("button", { name: confirmName }) as HTMLButtonElement).disabled).toBe(false);
    expect((screen.getByRole("button", { name: keepName }) as HTMLButtonElement).disabled).toBe(false);
    expect(screen.getByRole("status", { hidden: true }).textContent).toBe("");
  });

  it("lets the learner retry after a failure", async () => {
    deleteMock.mockResolvedValueOnce({ ok: false, code: "NETWORK_ERROR" });
    renderList();
    openDelete("chợ");
    confirm();
    await screen.findByRole("alert");

    deleteMock.mockResolvedValueOnce({ ok: true });
    pendingRemoval = "c1";
    confirm();

    await waitFor(() => expect(deleteMock).toHaveBeenCalledTimes(2));
    await waitFor(() => expect(refresh).toHaveBeenCalledTimes(1));
  });

  it("keeps the already-removed message visible and refreshes the list only once the dialog is dismissed", async () => {
    deleteMock.mockResolvedValue({ ok: false, code: "CARD_NOT_FOUND" });
    renderList();
    openDelete("nông dân");
    confirm();

    const alert = await screen.findByRole("alert");
    expect(alert.textContent).toBe(en["collections.errors.cardNotFound"]);
    // Refreshing now would drop the row hosting this dialog and swallow the message.
    expect(refresh).not.toHaveBeenCalled();
    expect(screen.getByRole("alertdialog")).toBeTruthy();

    pendingRemoval = "c2";
    fireEvent.click(screen.getByRole("button", { name: keepName }));

    await waitFor(() => expect(screen.queryByRole("alertdialog")).toBeNull());
    expect(refresh).toHaveBeenCalledTimes(1);
    await waitFor(() => expect(document.activeElement).toBe(document.getElementById("page-title")));
  });

  it("refreshes after dismissal when the collection itself is gone", async () => {
    deleteMock.mockResolvedValue({ ok: false, code: "COLLECTION_NOT_FOUND" });
    renderList();
    openDelete("chợ");
    confirm();

    await screen.findByRole("alert");
    expect(refresh).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole("button", { name: keepName }));

    await waitFor(() => expect(refresh).toHaveBeenCalledTimes(1));
  });
});

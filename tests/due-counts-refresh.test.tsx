// @vitest-environment jsdom
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { NextIntlClientProvider } from "next-intl";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import type { ReactElement } from "react";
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
  createCollection: vi.fn(),
  renameCollection: vi.fn(),
  deleteCollection: vi.fn(),
}));
vi.mock("@/features/study/study-api", () => ({
  browserTimeZone: () => "UTC",
  fetchDueCounts: vi.fn(),
}));

import {
  createCard,
  createCollection,
  deleteCard,
  deleteCollection,
  updateCard,
} from "@/features/collections/collections-api";
import { AddCardButton } from "@/features/collections/AddCardButton";
import { CardActions } from "@/features/collections/CardActions";
import { CollectionActions } from "@/features/collections/CollectionActions";
import { NewCollectionButton } from "@/features/collections/NewCollectionButton";
import { StatusProvider } from "@/features/collections/StatusContext";
import { DueCountsProvider } from "@/features/study/DueCounts";
import { fetchDueCounts } from "@/features/study/study-api";

const fn = (mock: unknown) => mock as ReturnType<typeof vi.fn>;
const createCardMock = fn(createCard);
const updateCardMock = fn(updateCard);
const deleteCardMock = fn(deleteCard);
const createCollectionMock = fn(createCollection);
const deleteCollectionMock = fn(deleteCollection);
const fetchMock = fn(fetchDueCounts);
const en = flatten(loadCatalog("en"));

beforeEach(() => {
  fetchMock.mockResolvedValue({ ok: true, counts: {} });
});

afterEach(() => {
  cleanup();
  for (const mock of [
    createCardMock,
    updateCardMock,
    deleteCardMock,
    createCollectionMock,
    deleteCollectionMock,
    fetchMock,
    refresh,
    push,
  ]) {
    mock.mockReset();
  }
  window.sessionStorage.clear();
});

const card = {
  id: "c1",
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

function renderIn(element: ReactElement, { provider = true }: { provider?: boolean } = {}) {
  const body = (
    <StatusProvider>
      <h1 id="page-title" tabIndex={-1}>
        Title
      </h1>
      {element}
    </StatusProvider>
  );

  return render(
    <NextIntlClientProvider locale="en" messages={loadCatalog("en")} timeZone="UTC">
      {provider ? <DueCountsProvider>{body}</DueCountsProvider> : body}
    </NextIntlClientProvider>,
  );
}

const addCard = (
  <AddCardButton collectionId="col1" locale="en" targetLanguage="vi" nativeLanguage="en" />
);
const cardActions = (
  <CardActions
    card={card}
    collectionId="col1"
    collectionDisplayName="Travel"
    locale="en"
    targetLanguage="vi"
    nativeLanguage="en"
  />
);
const collectionActions = (afterDelete: "refresh" | "leave") => (
  <CollectionActions
    collection={{ id: "c1", name: "Travel", isDefault: false, cardCount: 2 }}
    displayName="Travel"
    locale="en"
    afterDelete={afterDelete}
  />
);

/** The mount fetch of the real provider has happened exactly once. */
async function mounted() {
  await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(1));
}

/** Lets any stray extra request show up before asserting a count that must not grow. */
async function settle() {
  await new Promise((resolve) => setTimeout(resolve, 30));
}

function click(name: string) {
  fireEvent.click(screen.getByRole("button", { name }));
}

function fillAddForm() {
  fireEvent.change(screen.getByLabelText(en["collections.cards.form.word"]!), {
    target: { value: "chợ" },
  });
  fireEvent.change(screen.getByLabelText(en["collections.cards.form.meaning"]!), {
    target: { value: "market" },
  });
}

describe("due counts refresh after card and collection changes (WR-07)", () => {
  it("refetches once after a card is added", async () => {
    createCardMock.mockResolvedValue({ ok: true, card });
    renderIn(addCard);
    await mounted();

    click(en["collections.cards.add"]!);
    fillAddForm();
    click(en["collections.cards.form.submitAdd"]!);

    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(2));
    await settle();
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it("does not refetch when adding a card fails", async () => {
    createCardMock.mockResolvedValue({ ok: false, code: "NETWORK_ERROR" });
    renderIn(addCard);
    await mounted();

    click(en["collections.cards.add"]!);
    fillAddForm();
    click(en["collections.cards.form.submitAdd"]!);

    await screen.findByRole("alert");
    await settle();
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("refetches once after a card edit is saved", async () => {
    updateCardMock.mockResolvedValue({ ok: true, card: { ...card, meaning: "marketplace" } });
    renderIn(cardActions);
    await mounted();

    click("Edit chợ");
    click(en["collections.cards.form.submitEdit"]!);

    await waitFor(() => expect(updateCardMock).toHaveBeenCalledTimes(1));
    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(2));
    await settle();
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it("refetches once after a card is deleted, and not when the delete fails", async () => {
    deleteCardMock.mockResolvedValueOnce({ ok: false, code: "NETWORK_ERROR" });
    renderIn(cardActions);
    await mounted();

    click("Delete chợ");
    click(en["collections.cards.deleteConfirm"]!);
    await screen.findByRole("alert");
    await settle();
    expect(fetchMock).toHaveBeenCalledTimes(1);

    deleteCardMock.mockResolvedValueOnce({ ok: true });
    click(en["collections.cards.deleteConfirm"]!);

    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(2));
    await settle();
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it("refetches once after a collection is created, and not when the create fails", async () => {
    createCollectionMock.mockResolvedValueOnce({ ok: false, code: "COLLECTION_NAME_TAKEN" });
    renderIn(<NewCollectionButton />);
    await mounted();

    click(en["collections.new"]!);
    fireEvent.change(screen.getByLabelText(en["collections.name.label"]!), {
      target: { value: "Travel" },
    });
    click(en["collections.name.create"]!);
    await screen.findByRole("alert");
    await settle();
    expect(fetchMock).toHaveBeenCalledTimes(1);

    createCollectionMock.mockResolvedValueOnce({
      ok: true,
      collection: {
        id: "n1",
        name: "Travel",
        isDefault: false,
        cardCount: 0,
        createdAt: "2026-11-01T10:00:00.000Z",
        updatedAt: "2026-11-01T10:00:00.000Z",
      },
    });
    click(en["collections.name.create"]!);

    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(2));
    await settle();
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it("refetches once after a collection is deleted on the grid (afterDelete refresh)", async () => {
    deleteCollectionMock.mockResolvedValue({ ok: true, deletedCards: 2 });
    renderIn(collectionActions("refresh"));
    await mounted();

    click("Delete Travel");
    click(en["collections.deleteCollection.confirm"]!);

    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(2));
    await settle();
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it("does not refetch after a delete that leaves the page (the grid's own provider fetches on mount)", async () => {
    deleteCollectionMock.mockResolvedValue({ ok: true, deletedCards: 2 });
    renderIn(collectionActions("leave"));
    await mounted();

    click("Delete Travel");
    click(en["collections.deleteCollection.confirm"]!);

    await waitFor(() => expect(push).toHaveBeenCalledTimes(1));
    await settle();
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("is a safe no-op outside a DueCountsProvider (no throw, no request)", async () => {
    deleteCardMock.mockResolvedValue({ ok: true });
    renderIn(cardActions, { provider: false });
    click("Delete chợ");
    click(en["collections.cards.deleteConfirm"]!);
    await waitFor(() => expect(refresh).toHaveBeenCalledTimes(1));
    cleanup();
    refresh.mockReset();

    createCardMock.mockResolvedValue({ ok: true, card });
    renderIn(addCard, { provider: false });
    click(en["collections.cards.add"]!);
    fillAddForm();
    click(en["collections.cards.form.submitAdd"]!);
    await waitFor(() => expect(refresh).toHaveBeenCalledTimes(1));

    await settle();
    expect(fetchMock).not.toHaveBeenCalled();
  });
});

describe("DueCountsProvider placement (WR-07)", () => {
  const appDir = resolve(__dirname, "../src/app/[locale]/(app)/collections");
  const detail = readFileSync(resolve(appDir, "[collectionId]/page.tsx"), "utf8");
  const grid = readFileSync(resolve(appDir, "page.tsx"), "utf8");

  // JSX tag forms only: the import lines also contain the bare component names.
  const open = (name: string) => `<${name}`;
  const close = (name: string) => `</${name}>`;

  it("encloses the header, the add button and the card list on the detail page", () => {
    const providerOpen = detail.indexOf(open("DueCountsProvider"));
    const providerClose = detail.indexOf(close("DueCountsProvider"));

    expect(providerOpen).toBeGreaterThan(-1);
    expect(providerOpen).toBeLessThan(detail.indexOf(open("AddCardButton")));
    expect(providerOpen).toBeLessThan(detail.indexOf(open("CardList")));
    expect(providerClose).toBeGreaterThan(detail.indexOf(open("CardList")));
  });

  it("encloses the New collection button and the grid on the collections page", () => {
    const providerOpen = grid.indexOf(open("DueCountsProvider"));
    const providerClose = grid.indexOf(close("DueCountsProvider"));

    expect(providerOpen).toBeGreaterThan(-1);
    expect(providerOpen).toBeLessThan(grid.indexOf(open("NewCollectionButton")));
    expect(providerClose).toBeGreaterThan(grid.indexOf(open("CollectionGrid")));
  });
});

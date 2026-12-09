import { afterEach, describe, expect, it, vi } from "vitest";
import { createCard, deleteCard, updateCard } from "@/features/collections/collections-api";
import { cardErrorKey } from "@/features/collections/collection-errors";

/** COLL-04 — the never-throw card client wrappers against a stubbed fetch. */

const fetchMock = vi.fn();

afterEach(() => {
  fetchMock.mockReset();
  vi.unstubAllGlobals();
});

function stub(response: Response | Error) {
  vi.stubGlobal("fetch", fetchMock);
  fetchMock.mockImplementation(async () => {
    if (response instanceof Error) throw response;
    return response;
  });
}

const card = {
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

const body = {
  word: "chợ",
  meaning: "market",
  phonetic: null,
  example: null,
  pos: null,
  cefr: null,
};

describe("createCard", () => {
  it("POSTs the body to the collection's cards route with credentials and returns the card", async () => {
    stub(new Response(JSON.stringify({ ok: true, card }), { status: 201 }));

    await expect(createCard("a b/c", body)).resolves.toEqual({ ok: true, card });

    const [url, init] = fetchMock.mock.calls[0]!;
    expect(String(url)).toMatch(/\/api\/collections\/a%20b%2Fc\/cards$/);
    expect(init).toMatchObject({
      method: "POST",
      credentials: "include",
      body: JSON.stringify(body),
    });
  });

  it("passes the existing card through for CARD_DUPLICATE", async () => {
    const existing = { id: "e1", word: "chợ", meaning: null };
    stub(new Response(JSON.stringify({ ok: false, error: "CARD_DUPLICATE", existing }), { status: 409 }));

    await expect(createCard("c1", body)).resolves.toEqual({
      ok: false,
      code: "CARD_DUPLICATE",
      existing,
    });
  });

  it("drops a stray existing field on every other code", async () => {
    stub(
      new Response(
        JSON.stringify({ ok: false, error: "COLLECTION_INVALID_INPUT", existing: { id: "x" } }),
        { status: 400 },
      ),
    );

    await expect(createCard("c1", body)).resolves.toEqual({
      ok: false,
      code: "COLLECTION_INVALID_INPUT",
    });
  });

  it("returns CARD_DUPLICATE without existing when the body lacks a usable one", async () => {
    stub(new Response(JSON.stringify({ ok: false, error: "CARD_DUPLICATE" }), { status: 409 }));

    await expect(createCard("c1", body)).resolves.toEqual({ ok: false, code: "CARD_DUPLICATE" });
  });

  it("returns INTERNAL_ERROR for a body without a code and NETWORK_ERROR when fetch throws", async () => {
    stub(new Response("not json", { status: 500 }));
    await expect(createCard("c1", body)).resolves.toEqual({ ok: false, code: "INTERNAL_ERROR" });

    stub(new Error("offline"));
    await expect(createCard("c1", body)).resolves.toEqual({ ok: false, code: "NETWORK_ERROR" });
  });
});

describe("updateCard", () => {
  it("PATCHes the full body to the card's route with credentials and returns the card", async () => {
    stub(new Response(JSON.stringify({ ok: true, card }), { status: 200 }));

    await expect(updateCard("c 1", "k/2", body)).resolves.toEqual({ ok: true, card });

    const [url, init] = fetchMock.mock.calls[0]!;
    expect(String(url)).toMatch(/\/api\/collections\/c%201\/cards\/k%2F2$/);
    expect(init).toMatchObject({
      method: "PATCH",
      credentials: "include",
      body: JSON.stringify(body),
    });
  });

  it("passes the existing card through for CARD_DUPLICATE and the code for CARD_NOT_FOUND", async () => {
    const existing = { id: "e1", word: "chợ", meaning: "bazaar" };
    stub(new Response(JSON.stringify({ ok: false, error: "CARD_DUPLICATE", existing }), { status: 409 }));
    await expect(updateCard("c1", "k1", body)).resolves.toEqual({
      ok: false,
      code: "CARD_DUPLICATE",
      existing,
    });

    stub(new Response(JSON.stringify({ ok: false, error: "CARD_NOT_FOUND" }), { status: 404 }));
    await expect(updateCard("c1", "k1", body)).resolves.toEqual({ ok: false, code: "CARD_NOT_FOUND" });
  });

  it("returns NETWORK_ERROR when fetch throws", async () => {
    stub(new Error("offline"));

    await expect(updateCard("c1", "k1", body)).resolves.toEqual({ ok: false, code: "NETWORK_ERROR" });
  });
});

describe("deleteCard", () => {
  it("DELETEs the card's route with credentials and returns ok", async () => {
    stub(new Response(JSON.stringify({ ok: true }), { status: 200 }));

    await expect(deleteCard("c 1", "k/2")).resolves.toEqual({ ok: true });

    const [url, init] = fetchMock.mock.calls[0]!;
    expect(String(url)).toMatch(/\/api\/collections\/c%201\/cards\/k%2F2$/);
    expect(init).toMatchObject({ method: "DELETE", credentials: "include" });
    expect(init).not.toHaveProperty("body");
  });

  it("returns the server code on failure and never throws", async () => {
    stub(new Response(JSON.stringify({ ok: false, error: "CARD_NOT_FOUND" }), { status: 404 }));
    await expect(deleteCard("c1", "k1")).resolves.toEqual({ ok: false, code: "CARD_NOT_FOUND" });

    stub(new Response("oops", { status: 500 }));
    await expect(deleteCard("c1", "k1")).resolves.toEqual({ ok: false, code: "INTERNAL_ERROR" });

    stub(new Error("offline"));
    await expect(deleteCard("c1", "k1")).resolves.toEqual({ ok: false, code: "NETWORK_ERROR" });
  });
});

describe("cardErrorKey (T-03-28)", () => {
  it.each([
    ["COLLECTION_INVALID_INPUT", "cards.form.errors.invalid"],
    ["CARD_NOT_FOUND", "errors.cardNotFound"],
    ["CARD_LIMIT_REACHED", "errors.cardLimitReached"],
    ["COLLECTION_NOT_FOUND", "errors.notFound"],
    ["COLLECTION_RATE_LIMITED", "errors.rateLimited"],
    ["NETWORK_ERROR", "errors.network"],
    ["ANYTHING_ELSE", "errors.generic"],
  ])("maps %s to %s", (code, key) => {
    expect(cardErrorKey(code)).toBe(key);
  });
});

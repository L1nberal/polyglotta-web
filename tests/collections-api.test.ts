import { afterEach, describe, expect, it, vi } from "vitest";
import {
  createCollection,
  deleteCollection,
  renameCollection,
} from "@/features/collections/collections-api";
import { collectionErrorKey } from "@/features/collections/collection-errors";

/** COLL-01 — the never-throw client wrappers against a stubbed fetch. */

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

const summary = {
  id: "c1",
  name: "Travel",
  isDefault: false,
  cardCount: 0,
  createdAt: "2026-11-01T10:00:00.000Z",
  updatedAt: "2026-11-01T10:00:00.000Z",
};

describe("createCollection", () => {
  it("POSTs the name with credentials and returns the created collection", async () => {
    stub(new Response(JSON.stringify({ ok: true, collection: summary }), { status: 201 }));

    await expect(createCollection("Travel")).resolves.toEqual({ ok: true, collection: summary });

    const [url, init] = fetchMock.mock.calls[0]!;
    expect(String(url)).toMatch(/\/api\/collections$/);
    expect(init).toMatchObject({
      method: "POST",
      credentials: "include",
      body: JSON.stringify({ name: "Travel" }),
    });
  });

  it("returns the server error code on a 409", async () => {
    stub(new Response(JSON.stringify({ ok: false, error: "COLLECTION_NAME_TAKEN" }), { status: 409 }));

    await expect(createCollection("Travel")).resolves.toEqual({
      ok: false,
      code: "COLLECTION_NAME_TAKEN",
    });
  });

  it("returns INTERNAL_ERROR for a body without a code and NETWORK_ERROR when fetch throws", async () => {
    stub(new Response("not json", { status: 500 }));
    await expect(createCollection("Travel")).resolves.toEqual({ ok: false, code: "INTERNAL_ERROR" });

    stub(new Error("offline"));
    await expect(createCollection("Travel")).resolves.toEqual({ ok: false, code: "NETWORK_ERROR" });
  });
});

describe("renameCollection", () => {
  it("PATCHes the url-encoded id with the new name", async () => {
    stub(new Response(JSON.stringify({ ok: true, collection: summary }), { status: 200 }));

    await expect(renameCollection("a b/c", "Food")).resolves.toEqual({
      ok: true,
      collection: summary,
    });

    const [url, init] = fetchMock.mock.calls[0]!;
    expect(String(url)).toMatch(/\/api\/collections\/a%20b%2Fc$/);
    expect(init).toMatchObject({ method: "PATCH", body: JSON.stringify({ name: "Food" }) });
  });

  it("returns COLLECTION_NOT_FOUND from a 404", async () => {
    stub(new Response(JSON.stringify({ ok: false, error: "COLLECTION_NOT_FOUND" }), { status: 404 }));

    await expect(renameCollection("c1", "Food")).resolves.toEqual({
      ok: false,
      code: "COLLECTION_NOT_FOUND",
    });
  });
});

describe("deleteCollection", () => {
  it("DELETEs the url-encoded id and returns the deleted card count", async () => {
    stub(new Response(JSON.stringify({ ok: true, deletedCards: 3 }), { status: 200 }));

    await expect(deleteCollection("c1")).resolves.toEqual({ ok: true, deletedCards: 3 });

    const [url, init] = fetchMock.mock.calls[0]!;
    expect(String(url)).toMatch(/\/api\/collections\/c1$/);
    expect(init).toMatchObject({ method: "DELETE", credentials: "include" });
    expect((init as RequestInit).body).toBeUndefined();
  });

  it("returns COLLECTION_DEFAULT_PROTECTED from a 409 and NETWORK_ERROR when fetch throws", async () => {
    stub(
      new Response(JSON.stringify({ ok: false, error: "COLLECTION_DEFAULT_PROTECTED" }), {
        status: 409,
      }),
    );
    await expect(deleteCollection("c1")).resolves.toEqual({
      ok: false,
      code: "COLLECTION_DEFAULT_PROTECTED",
    });

    stub(new Error("offline"));
    await expect(deleteCollection("c1")).resolves.toEqual({ ok: false, code: "NETWORK_ERROR" });
  });
});

describe("collectionErrorKey (T-03-19)", () => {
  it.each([
    ["COLLECTION_INVALID_INPUT", "errors.nameInvalid"],
    ["COLLECTION_NAME_TAKEN", "errors.nameTaken"],
    ["COLLECTION_LIMIT_REACHED", "errors.limitReached"],
    ["COLLECTION_NOT_FOUND", "errors.notFound"],
    ["COLLECTION_DEFAULT_PROTECTED", "errors.defaultProtected"],
    ["COLLECTION_RATE_LIMITED", "errors.rateLimited"],
    ["NETWORK_ERROR", "errors.network"],
    ["INTERNAL_ERROR", "errors.generic"],
    ["ANYTHING_ELSE", "errors.generic"],
  ])("maps %s to %s", (code, key) => {
    expect(collectionErrorKey(code)).toBe(key);
  });
});

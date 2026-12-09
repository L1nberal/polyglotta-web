import { beforeEach, describe, expect, it, vi } from "vitest";
import type { ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { NextIntlClientProvider, createFormatter, createTranslator } from "next-intl";
import { loadCatalog } from "./helpers";

/**
 * COLL-01 / D-04 — runs the real collections page Server Component, the real
 * getServerSession and fetchCollections, mocking only framework edges
 * (next/headers, next-intl/server) and global fetch standing in for the API.
 */

let cookieString = "";

vi.mock("next/headers", () => ({
  cookies: async () => ({ toString: () => cookieString }),
}));
vi.mock("next-intl/server", () => ({
  getTranslations: async (namespace: string) =>
    createTranslator({ locale: "en", messages: loadCatalog("en"), namespace }),
  getFormatter: async () => createFormatter({ locale: "en", timeZone: "UTC" }),
  setRequestLocale: () => {},
}));

vi.mock("next/navigation", () => ({
  useRouter: () => ({ refresh: vi.fn(), push: vi.fn() }),
}));

const fetchMock = vi.fn();

const profile = {
  id: "u1",
  name: "n",
  email: "e@x.y",
  nativeLanguage: "en",
  targetLanguage: "vi",
  onboardingCompleted: true,
};

function collection(over: Record<string, unknown> = {}) {
  return {
    id: "11111111-1111-4111-8111-111111111111",
    name: "Travel",
    isDefault: false,
    cardCount: 5,
    createdAt: "2026-11-01T10:00:00.000Z",
    updatedAt: "2026-11-15T10:00:00.000Z",
    ...over,
  };
}

const defaultCollection = (over: Record<string, unknown> = {}) =>
  collection({
    id: "00000000-0000-4000-8000-000000000000",
    name: null,
    isDefault: true,
    cardCount: 1,
    ...over,
  });

/** Answers /api/me with the profile and the list route with `listResponse`. */
function api(listResponse: Response | Error) {
  fetchMock.mockImplementation(async (url: string) => {
    if (url.endsWith("/api/me")) return new Response(JSON.stringify(profile), { status: 200 });
    if (url.endsWith("/api/collections")) {
      if (listResponse instanceof Error) throw listResponse;
      return listResponse;
    }
    throw new Error(`unexpected fetch ${url}`);
  });
}

function listOk(collections: unknown[]) {
  return new Response(JSON.stringify({ ok: true, collections }), { status: 200 });
}

async function renderPage(locale = "en"): Promise<string> {
  const { default: CollectionsPage } = await import("@/app/[locale]/(app)/collections/page");
  const element = await CollectionsPage({ params: Promise.resolve({ locale }) });
  // The (app) layout mounts the provider the client islands read from.
  return renderToStaticMarkup(
    <NextIntlClientProvider locale="en" messages={loadCatalog("en")} timeZone="UTC">
      {element as ReactNode}
    </NextIntlClientProvider>,
  );
}

beforeEach(() => {
  fetchMock.mockReset();
  vi.stubGlobal("fetch", fetchMock);
  cookieString = "better-auth.session_token=abc";
});

describe("collections page tiles (COLL-01, D-04)", () => {
  it("renders one tile per collection in API order with a link to its detail page", async () => {
    api(
      listOk([
        defaultCollection(),
        collection({ id: "22222222-2222-4222-8222-222222222222", name: "Travel" }),
        collection({ id: "33333333-3333-4333-8333-333333333333", name: "Food" }),
      ]),
    );

    const html = await renderPage();

    expect(html.match(/<li/g)).toHaveLength(3);
    expect(html.indexOf("My words")).toBeLessThan(html.indexOf("Travel"));
    expect(html.indexOf("Travel")).toBeLessThan(html.indexOf("Food"));
    expect(html).toMatch(
      /<a [^>]*href="\/en\/collections\/22222222-2222-4222-8222-222222222222"[^>]*>Travel<\/a>/,
    );
    expect(html).toMatch(
      /<a [^>]*href="\/en\/collections\/00000000-0000-4000-8000-000000000000"[^>]*>My words<\/a>/,
    );
    expect(html).toContain("after:absolute");
    expect(html).toContain("<h1");
    expect(html).toContain(">Collections<");
  });

  it("shows the localized default name and the only Default badge for the null-name default", async () => {
    api(listOk([defaultCollection(), collection()]));

    const html = await renderPage();

    expect(html).toContain("My words");
    expect(html.match(/>Default</g)).toHaveLength(1);
    expect(html.indexOf("My words")).toBeLessThan(html.indexOf(">Default<"));
  });

  it("prints the card count with the plural for none, one and many", async () => {
    api(
      listOk([
        defaultCollection({ cardCount: 0 }),
        collection({ id: "a", name: "One", cardCount: 1 }),
        collection({ id: "b", name: "Five", cardCount: 5 }),
      ]),
    );

    const html = await renderPage();

    expect(html).toContain(">No cards yet<");
    expect(html).toContain(">1 card<");
    expect(html).toContain(">5 cards<");
  });

  it("formats the updated date in UTC with the next-intl medium style", async () => {
    api(listOk([collection({ updatedAt: "2026-11-15T10:00:00.000Z" })]));

    const html = await renderPage();

    expect(html).toContain(">Updated Nov 15, 2026<");
  });

  it("keeps the UTC calendar day for a late-evening UTC timestamp", async () => {
    api(listOk([collection({ updatedAt: "2026-11-15T23:30:00.000Z" })]));

    expect(await renderPage()).toContain(">Updated Nov 15, 2026<");
  });

  it("shows the all-empty hint only when every collection has no cards", async () => {
    api(listOk([defaultCollection({ cardCount: 0 }), collection({ id: "a", cardCount: 0 })]));
    const empty = await renderPage("vi");

    expect(empty).toContain("Your collections are empty.");
    expect(empty).toMatch(/<a [^>]*href="\/vi\/analyze"[^>]*>Analyze a passage<\/a>/);
    expect(empty).toContain("border-dashed");

    api(listOk([defaultCollection({ cardCount: 0 }), collection({ id: "a", cardCount: 2 })]));
    const populated = await renderPage();

    expect(populated).not.toContain("Your collections are empty.");
    expect(populated).not.toContain("border-dashed");
  });

  it("renders collection names containing markup as escaped text", async () => {
    api(listOk([collection({ name: "<img src=x onerror=alert(1)>" })]));

    const html = await renderPage();

    expect(html).not.toContain("<img");
    expect(html).toContain("&lt;img src=x onerror=alert(1)&gt;");
  });
});

describe("collections page New collection control (COLL-01)", () => {
  it("renders exactly one filled New collection button beside the h1 in the ok state", async () => {
    api(listOk([defaultCollection(), collection()]));

    const html = await renderPage();

    expect(html.match(/>New collection</g)).toHaveLength(1);
    expect(html).toMatch(/<button[^>]*>(<svg[^>]*>.*?<\/svg>)?New collection<\/button>/);
    expect(html.indexOf("<h1")).toBeLessThan(html.indexOf("New collection"));
  });
});

describe("collections page Import control (XFER-09, D-16)", () => {
  it("renders the outline Import button in the header group, immediately before New collection", async () => {
    api(listOk([defaultCollection(), collection()]));

    const html = await renderPage();
    const importAt = html.search(/>Import<\/button>/);
    const newAt = html.indexOf(">New collection<");

    expect(html.match(/>Import</g)).toHaveLength(1);
    expect(html.indexOf("<h1")).toBeLessThan(importAt);
    expect(importAt).toBeGreaterThan(-1);
    expect(importAt).toBeLessThan(newAt);
    // Same header group, nothing between the two buttons but markup of the buttons themselves.
    expect(html.slice(importAt, newAt)).not.toMatch(/<h1|<ul|<main/);
    expect(html).toContain("max-sm:flex-col-reverse");
    // The trigger is the outline variant, so New collection stays the one filled button.
    expect(html.slice(html.lastIndexOf("<button", importAt), importAt)).toContain('data-variant="outline"');
  });

  it("does not offer Import when the collections failed to load", async () => {
    api(new Response("{}", { status: 500 }));

    expect(await renderPage()).not.toContain(">Import<");
  });
});

describe("collections page Study entry (STUDY-01, D-18)", () => {
  const ZERO_ID = "44444444-4444-4444-8444-444444444444";

  it("gives every tile a Study link to its study route, the 0-card collection included", async () => {
    api(
      listOk([
        defaultCollection({ cardCount: 0 }),
        collection({ id: ZERO_ID, name: "Empty", cardCount: 0 }),
        collection({ id: "22222222-2222-4222-8222-222222222222", name: "Travel" }),
      ]),
    );

    const html = await renderPage();

    expect(html.match(/>Study</g)).toHaveLength(3);
    expect(html).toMatch(
      /<a [^>]*href="\/en\/collections\/22222222-2222-4222-8222-222222222222\/study"[^>]*>/,
    );
    expect(html).toContain(`href="/en/collections/${ZERO_ID}/study"`);
    expect(html).toContain('href="/en/collections/00000000-0000-4000-8000-000000000000/study"');
    expect(html).toContain('aria-label="Study Travel"');
    expect(html).toContain('aria-label="Study Empty"');
    expect(html).toContain('aria-label="Study My words"');
  });

  it("puts Study first in the flex-wrap actions row, before Rename, outside the name link", async () => {
    api(listOk([collection({ id: "a", name: "Travel" })]));

    const html = await renderPage();

    expect(html).toContain("relative z-10 mt-auto flex flex-wrap items-center justify-end gap-2");
    expect(html).toContain('<div class="mr-auto">');
    expect(html.indexOf('aria-label="Study Travel"')).toBeLessThan(
      html.indexOf('aria-label="Rename Travel"'),
    );
    expect(html).not.toMatch(/<a [^>]*>(?:(?!<\/a>)[\s\S])*<button/);
  });

  it("reserves the due line under the card count with a skeleton before the counts arrive", async () => {
    api(listOk([collection({ id: "a", name: "Travel" })]));

    const html = await renderPage();

    expect(html).toContain('<div class="min-h-5"><span aria-hidden="true"');
    expect(html.indexOf(">5 cards<")).toBeLessThan(html.indexOf('class="min-h-5"><span'));
    expect(html.indexOf('class="min-h-5"><span')).toBeLessThan(html.indexOf(">Updated "));
  });

  it("makes no due-counts request on the server (the browser zone is needed)", async () => {
    api(listOk([collection()]));

    await renderPage();

    expect(fetchMock.mock.calls.some(([url]) => String(url).includes("due-counts"))).toBe(false);
  });
});

describe("collections page Rename control (D-02)", () => {
  it("offers Rename on every tile, the default included, with the collection name in its accessible name", async () => {
    api(listOk([defaultCollection(), collection({ id: "a", name: "Travel" })]));

    const html = await renderPage();

    expect(html).toContain('aria-label="Rename My words"');
    expect(html).toContain('aria-label="Rename Travel"');
    expect(html.match(/>Rename</g)).toHaveLength(2);
  });

  it("keeps every Rename button outside the name link (no button inside an anchor)", async () => {
    api(listOk([defaultCollection(), collection({ id: "a", name: "Travel" })]));

    const html = await renderPage();

    expect(html).not.toMatch(/<a [^>]*>(?:(?!<\/a>)[\s\S])*<button/);
  });
});

describe("collections page Delete control (D-02, D-03)", () => {
  it("offers Delete only on non-default tiles, never on the default", async () => {
    api(
      listOk([
        defaultCollection(),
        collection({ id: "a", name: "Travel" }),
        collection({ id: "b", name: "Food" }),
      ]),
    );

    const html = await renderPage();

    expect(html).toContain('aria-label="Delete Travel"');
    expect(html).toContain('aria-label="Delete Food"');
    expect(html).not.toContain('aria-label="Delete My words"');
    expect(html.match(/>Delete</g)).toHaveLength(2);
    expect(html.match(/>Rename</g)).toHaveLength(3);
  });

  it("renders an always-mounted empty status line directly under the header", async () => {
    api(listOk([defaultCollection(), collection()]));

    const html = await renderPage();

    expect(html).toMatch(/<p role="status"[^>]*><\/p>/);
    expect(html.indexOf("<h1")).toBeLessThan(html.indexOf('role="status"'));
    expect(html.indexOf('role="status"')).toBeLessThan(html.indexOf("<ul"));
  });

  it("keeps every Delete button outside the name link", async () => {
    api(listOk([collection({ id: "a", name: "Travel" })]));

    expect(await renderPage()).not.toMatch(/<a [^>]*>(?:(?!<\/a>)[\s\S])*<button/);
  });
});

describe("collections page load error (UI E1)", () => {
  const errorText =
    /<[a-z]+ [^>]*role="alert"[^>]*>We couldn&#x27;t load your collections\. Reload the page to try again\.</;

  it("shows an alert with no grid and no retry button when the list answers 500", async () => {
    api(new Response("{}", { status: 500 }));

    const html = await renderPage();

    expect(html).toMatch(errorText);
    expect(html).not.toContain("<ul");
    expect(html).not.toMatch(/<button/);
    expect(html).not.toContain("New collection");
    expect(html).not.toContain("Rename");
    expect(html).not.toContain("Delete");
    expect(html).not.toContain('role="status"');
    expect(html).toContain("<h1");
  });

  it("shows the same error when the list request throws", async () => {
    api(new Error("network down"));

    const html = await renderPage();

    expect(html).toMatch(errorText);
    expect(html).not.toContain("<ul");
  });

  it("renders nothing and never calls the API without a cookie (the layout gate redirects)", async () => {
    cookieString = "";
    api(listOk([collection()]));

    // Without a cookie the session is unauthenticated, so the page renders nothing.
    const { default: CollectionsPage } = await import("@/app/[locale]/(app)/collections/page");
    const element = await CollectionsPage({ params: Promise.resolve({ locale: "en" }) });

    expect(element).toBeNull();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("answers a body without ok true as an error", async () => {
    api(new Response(JSON.stringify({ ok: false }), { status: 200 }));

    expect(await renderPage()).toMatch(errorText);
  });
});

describe("fetchCollections request", () => {
  it("forwards the session cookie with no-store caching", async () => {
    api(listOk([collection()]));

    await renderPage();

    const call = fetchMock.mock.calls.find(([url]) => String(url).endsWith("/api/collections"));
    expect(call?.[1]).toMatchObject({
      headers: { cookie: "better-auth.session_token=abc" },
      cache: "no-store",
    });
  });

  it("returns a bare error status when the cookie is missing", async () => {
    cookieString = "";
    const { fetchCollections } = await import("@/features/collections/collections-server");

    await expect(fetchCollections()).resolves.toEqual({ status: "error" });
    expect(fetchMock).not.toHaveBeenCalled();
  });
});

import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { NextIntlClientProvider, createFormatter, createTranslator } from "next-intl";
import { loadCatalog } from "./helpers";

/**
 * G-06-1 / D-21, D-24, D-25 — the refreshed Collections, collection detail and
 * not-found screens: card-token tiles with a decorative accent bar, hover lift
 * classes, Baloo 2 headings, mascot and card-fan empty states, and the inert
 * data-motion hooks. Runs the real page Server Components with only framework
 * edges mocked and global fetch standing in for the API.
 */

let cookieString = "";

class NotFoundSignal extends Error {}

vi.mock("next/headers", () => ({
  cookies: async () => ({ toString: () => cookieString }),
}));
vi.mock("next-intl/server", () => ({
  getTranslations: async (namespace: string) =>
    createTranslator({ locale: "en", messages: loadCatalog("en"), namespace }),
  getFormatter: async () => createFormatter({ locale: "en", timeZone: "UTC" }),
  getLocale: async () => "en",
  setRequestLocale: () => {},
}));
vi.mock("next/navigation", () => ({
  notFound: () => {
    throw new NotFoundSignal("NEXT_NOT_FOUND");
  },
  useRouter: () => ({ refresh: vi.fn(), push: vi.fn() }),
}));

const fetchMock = vi.fn();

const COLLECTION_ID = "22222222-2222-4222-8222-222222222222";

const profile = {
  id: "u1",
  name: "n",
  email: "e@x.y",
  nativeLanguage: "en",
  targetLanguage: "vi",
  onboardingCompleted: true,
  wordLevels: true,
};

function collection(id: string, name: string, cardCount = 3) {
  return {
    id,
    name,
    isDefault: false,
    cardCount,
    createdAt: "2026-11-01T10:00:00.000Z",
    updatedAt: "2026-11-15T10:00:00.000Z",
  };
}

function card(id: string, word: string) {
  return {
    id,
    word,
    lemma: word,
    pos: "noun",
    cefr: "A1",
    meaning: "market",
    phonetic: null,
    example: null,
    imageUrl: null,
    createdAt: "2026-11-15T10:00:00.000Z",
  };
}

function api(routes: { collections?: unknown[]; cards?: unknown[] }) {
  fetchMock.mockImplementation(async (url: string) => {
    if (url.endsWith("/api/me")) return new Response(JSON.stringify(profile), { status: 200 });
    if (url.endsWith("/api/collections")) {
      return new Response(JSON.stringify({ ok: true, collections: routes.collections ?? [] }), {
        status: 200,
      });
    }
    if (/\/api\/collections\/[^/]+\/cards$/.test(url)) {
      return new Response(
        JSON.stringify({
          ok: true,
          collection: { id: COLLECTION_ID, name: "Travel", isDefault: false },
          cards: routes.cards ?? [],
        }),
        { status: 200 },
      );
    }
    throw new Error(`unexpected fetch ${url}`);
  });
}

function wrap(element: ReactNode): string {
  return renderToStaticMarkup(
    <NextIntlClientProvider locale="en" messages={loadCatalog("en")} timeZone="UTC">
      {element}
    </NextIntlClientProvider>,
  );
}

async function renderCollections(): Promise<string> {
  const { default: Page } = await import("@/app/[locale]/(app)/collections/page");
  return wrap((await Page({ params: Promise.resolve({ locale: "en" }) })) as ReactNode);
}

async function renderDetail(): Promise<string> {
  const { default: Page } = await import("@/app/[locale]/(app)/collections/[collectionId]/page");
  return wrap(
    (await Page({
      params: Promise.resolve({ locale: "en", collectionId: COLLECTION_ID }),
    })) as ReactNode,
  );
}

async function renderNotFound(): Promise<string> {
  const { default: NotFound } = await import(
    "@/app/[locale]/(app)/collections/[collectionId]/not-found"
  );
  return wrap((await NotFound()) as ReactNode);
}

/** Every `empty-art` wrapper: aria-hidden, wraps one decorative svg, no text. */
function emptyArt(html: string): string[] {
  return [...html.matchAll(/<div[^>]*data-motion="empty-art"[^>]*>([\s\S]*?)<\/svg><\/div>/g)].map(
    (m) => m[0],
  );
}

beforeEach(() => {
  fetchMock.mockReset();
  vi.stubGlobal("fetch", fetchMock);
  cookieString = "better-auth.session_token=abc";
});

describe("collections grid skin (D-21, D-24, D-25)", () => {
  async function fourTiles(): Promise<string> {
    api({
      collections: [
        collection("a", "One"),
        collection("b", "Two"),
        collection("c", "Three"),
        collection("d", "Four"),
        collection("e", "Five"),
      ],
    });
    return renderCollections();
  }

  it("renders card-token tiles with the tile hook, hover lift and the 80% focus ring", async () => {
    const html = await fourTiles();
    const tiles = html.match(/<div[^>]*data-motion="tile"[^>]*>/g) ?? [];

    expect(tiles).toHaveLength(5);
    for (const tile of tiles) {
      expect(tile).toContain("bg-card");
      expect(tile).toContain("rounded-2xl");
      expect(tile).toContain("motion-safe:hover:-translate-y-1");
      expect(tile).toContain("hover:shadow-(--shadow-lift)");
      expect(tile).toContain("ease-(--ease-pop)");
      expect(tile).toContain("has-[a:focus-visible]:ring-ring/80");
      expect(tile).not.toContain("bg-white");
      expect(tile).not.toContain("ring-ring/50");
    }
  });

  it("puts an aria-hidden accent bar on each tile cycling coral, teal, sun, violet", async () => {
    const html = await fourTiles();
    const bars = [...html.matchAll(/<span[^>]*data-accent-bar[^>]*>/g)].map((m) => m[0]);

    expect(bars).toHaveLength(5);
    for (const bar of bars) {
      expect(bar).toContain('aria-hidden="true"');
      expect(bar).toContain("h-2");
    }
    const tints = bars.map((bar) => /bg-(coral|teal|sun|violet)\b/.exec(bar)?.[1]);
    expect(tints.slice(0, 4)).toEqual(["coral", "teal", "sun", "violet"]);
    expect(new Set(tints.slice(0, 4)).size).toBe(4);
    expect(tints[4]).toBe("coral");
  });

  it("uses a Baloo 2 h1 and no inline style, opacity-0 or invisible on the tiles", async () => {
    const html = await fourTiles();

    expect(html).toMatch(/<h1[^>]*font-heading[^>]*tracking-normal[^>]*>Collections<\/h1>/);
    const grid = html.slice(html.indexOf("<ul"), html.indexOf("</ul>"));
    expect(grid).not.toContain("opacity-0");
    expect(grid).not.toContain("invisible");
    expect(grid).not.toMatch(/ style=/);
  });

  it("keeps the dashed hint and adds an aria-hidden empty-art card fan without text", async () => {
    api({ collections: [collection("a", "Empty", 0)] });

    const html = await renderCollections();
    const hint = html.slice(html.indexOf("border-dashed") - 200);

    expect(html).toContain("border-dashed");
    expect(hint).not.toContain("bg-white");
    expect(hint).not.toContain("opacity-0");
    expect(hint).not.toContain("invisible");
    const art = emptyArt(html);
    expect(art).toHaveLength(1);
    expect(art[0]).toContain('aria-hidden="true"');
    expect(art[0]).toContain("data-fan-card");
    expect(art[0].replace(/<[^>]*>/g, "")).toBe("");
  });

  it("shows no card fan while any collection has cards", async () => {
    api({ collections: [collection("a", "Full", 4)] });

    expect(emptyArt(await renderCollections())).toHaveLength(0);
  });
});

describe("collection detail and not-found skin (D-21, D-24, D-25)", () => {
  it("hooks the inner card of each row, never the focusable li, and keeps content-visibility", async () => {
    api({ cards: [card("c1", "chợ"), card("c2", "nông dân")] });

    const html = await renderDetail();
    const lis = html.match(/<li [^>]*>/g) ?? [];
    const rows = html.match(/<div[^>]*data-motion="card-row"[^>]*>/g) ?? [];

    expect(lis).toHaveLength(2);
    for (const li of lis) {
      expect(li).not.toContain("data-motion");
      expect(li).toContain('tabindex="-1"');
    }
    expect(rows).toHaveLength(2);
    for (const row of rows) {
      expect(row).toContain("rounded-2xl");
      expect(row).toContain("bg-card");
      expect(row).toContain("[content-visibility:auto]");
      expect(row).toContain("[contain-intrinsic-size:auto_160px]");
    }
    expect(html).toMatch(/<h1[^>]*font-heading[^>]*tracking-normal[^>]*>Travel<\/h1>/);
  });

  it("greets an empty collection with one aria-hidden mascot and a Baloo 2 heading", async () => {
    api({ cards: [] });

    const html = await renderDetail();
    const art = emptyArt(html);

    expect(art).toHaveLength(1);
    expect(art[0]).toContain('aria-hidden="true"');
    expect(art[0]).toContain('width="96"');
    expect(art[0]).toContain('data-mascot-mood="think"');
    expect(art[0].replace(/<[^>]*>/g, "")).toBe("");
    expect(html).toMatch(/<h2[^>]*font-heading[^>]*font-semibold[^>]*>/);
  });

  it("greets the not-found page with one aria-hidden mascot above a Baloo 2 h1", async () => {
    const html = await renderNotFound();
    const art = emptyArt(html);

    expect(art).toHaveLength(1);
    expect(art[0]).toContain('aria-hidden="true"');
    expect(art[0].replace(/<[^>]*>/g, "")).toBe("");
    expect(html.indexOf("data-motion=\"empty-art\"")).toBeLessThan(html.indexOf("<h1"));
    expect(html).toMatch(/<h1[^>]*font-heading[^>]*tracking-normal[^>]*>/);
  });
});

describe("no raw palette in features/collections (D-21)", () => {
  it("keeps no 50% ring alpha, raw white, neutral, gray or red-600 class", () => {
    const dir = join(process.cwd(), "src/features/collections");
    const offenders: string[] = [];

    for (const file of readdirSync(dir).filter((f) => f.endsWith(".tsx"))) {
      const source = readFileSync(join(dir, file), "utf8");
      if (/ring-ring\/50|\bbg-white\b|\b(?:text|bg|border)-(?:neutral|gray|slate|zinc)-\d+|\b(?:text|bg|border)-red-600\b/.test(source)) {
        offenders.push(file);
      }
    }

    expect(offenders).toEqual([]);
  });
});

import { beforeEach, describe, expect, it, vi } from "vitest";
import { createElement } from "react";
import type { ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { NextIntlClientProvider, createFormatter, createTranslator } from "next-intl";
import { loadCatalog } from "./helpers";

/**
 * COLL-03 / D-04 / D-09 / D-01 — runs the real collection detail page and
 * not-found segment, the real getServerSession and fetchCollectionCards,
 * mocking only framework edges (next/headers, next-intl/server,
 * next/navigation) and global fetch standing in for the API.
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
const DEFAULT_ID = "00000000-0000-4000-8000-000000000000";

let profile: Record<string, unknown> = {
  id: "u1",
  name: "n",
  email: "e@x.y",
  nativeLanguage: "en",
  targetLanguage: "vi",
  onboardingCompleted: true,
  // The server's word-level switch (G-05-12); the badge tests below run with levels ON.
  wordLevels: true,
};

function card(over: Record<string, unknown> = {}) {
  return {
    id: "c1",
    word: "chợ",
    lemma: "chợ",
    pos: "noun",
    cefr: "A1",
    meaning: "market",
    phonetic: "/t͡ɕɤ̌ː/",
    example: "Mẹ đi chợ mỗi sáng.",
    imageUrl: null,
    createdAt: "2026-11-15T10:00:00.000Z",
    ...over,
  };
}

type CollectionRefBody = { id: string; name: string | null; isDefault: boolean };

function detailOk(
  cards: unknown[],
  collection: CollectionRefBody = { id: COLLECTION_ID, name: "Travel", isDefault: false },
) {
  return new Response(JSON.stringify({ ok: true, collection, cards }), { status: 200 });
}

/** Answers /api/me with the profile and the cards route with `cardsResponse`. */
function api(cardsResponse: Response | Error) {
  fetchMock.mockImplementation(async (url: string) => {
    if (url.endsWith("/api/me")) return new Response(JSON.stringify(profile), { status: 200 });
    if (/\/api\/collections\/[^/]+\/cards$/.test(url)) {
      if (cardsResponse instanceof Error) throw cardsResponse;
      return cardsResponse;
    }
    throw new Error(`unexpected fetch ${url}`);
  });
}

async function renderPage(locale = "en", collectionId = COLLECTION_ID): Promise<string> {
  const { default: DetailPage } = await import(
    "@/app/[locale]/(app)/collections/[collectionId]/page"
  );
  const element = await DetailPage({ params: Promise.resolve({ locale, collectionId }) });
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
  profile = { ...profile, nativeLanguage: "en", targetLanguage: "vi", wordLevels: true };
});

describe("collection detail cards (COLL-03, D-04)", () => {
  it("renders the display name, count and one li per card in API order", async () => {
    api(
      detailOk([
        card({ id: "c2", word: "nông dân", meaning: "farmer", example: "Nông dân ra đồng." }),
        card(),
      ]),
    );

    const html = await renderPage();

    expect(html).toMatch(/<h1[^>]*>Travel<\/h1>/);
    expect(html).toContain(">2 cards<");
    expect(html.indexOf('id="card-c2"')).toBeGreaterThan(-1);
    expect(html.indexOf('id="card-c2"')).toBeLessThan(html.indexOf('id="card-c1"'));
    expect(html.match(/<li /g)).toHaveLength(2);
    expect(html).toContain('aria-label="Cards in Travel"');
    expect(html).toContain("farmer");
    expect(html).toContain("market");
    expect(html).not.toContain(">Default<");
  });

  it("shows the localized default name and the Default badge for the null-name default", async () => {
    api(detailOk([card()], { id: DEFAULT_ID, name: null, isDefault: true }));

    const html = await renderPage("en", DEFAULT_ID);

    expect(html).toMatch(/<h1[^>]*>My words<\/h1>/);
    expect(html).toContain(">Default<");
    expect(html).toContain('aria-label="Cards in My words"');
  });

  it("shows the singular count for one card", async () => {
    api(detailOk([card()]));

    expect(await renderPage()).toContain(">1 card<");
  });

  it("forwards the session cookie and url-encodes the id into the path", async () => {
    api(detailOk([card()]));

    await renderPage("en", "a b/c");

    const call = fetchMock.mock.calls.find(([url]) => String(url).includes("/cards"));
    expect(call?.[0]).toMatch(/\/api\/collections\/a%20b%2Fc\/cards$/);
    expect(call?.[1]).toMatchObject({
      headers: { cookie: "better-auth.session_token=abc" },
      cache: "no-store",
    });
  });
});

describe("card rows with nullable fields (D-09, D-01)", () => {
  it("shows no POS text and no CEFR badge for a card with neither", async () => {
    api(detailOk([card({ pos: null, cefr: null })]));

    const html = await renderPage();
    const row = html.split("<li ")[1]!;

    expect(row).toContain("chợ");
    expect(row).toContain("market");
    expect(row).toContain("Mẹ đi chợ mỗi sáng.");
    expect(row).not.toContain("noun");
    expect(row).not.toContain('role="img"');
    expect(row).not.toMatch(/Unknown|Level /i);
    expect(row).not.toMatch(/>\s*[-–—]\s*</);
  });

  it("shows the POS name and a CEFR badge named by analysis.cefrLabel for a full card", async () => {
    api(detailOk([card({ pos: "verb", cefr: "B2" })]));

    const html = await renderPage();

    expect(html).toContain(">verb<");
    expect(html).toMatch(/<span[^>]*role="img"[^>]*aria-label="Level B2"[^>]*>B2<\/span>/);
  });

  it("shows an HSK badge named Level HSK 3 for a card stored as hsk3 (G-05-4)", async () => {
    api(detailOk([card({ cefr: "hsk3" })]));

    const html = await renderPage();

    expect(html).toMatch(/<span[^>]*role="img"[^>]*aria-label="Level HSK 3"[^>]*>HSK 3<\/span>/);
    expect(html).not.toContain("Level hsk3");
  });

  it("shows HSK 7–9 with an en dash for a card stored as hsk7-9 (G-05-4)", async () => {
    api(detailOk([card({ cefr: "hsk7-9" })]));

    const html = await renderPage();

    expect(html).toMatch(/<span[^>]*role="img"[^>]*aria-label="Level HSK 7–9"[^>]*>HSK 7–9<\/span>/);
    expect(html).not.toContain("hsk7-9");
  });

  it("omits a null phonetic, meaning or example with no empty element", async () => {
    api(
      detailOk([
        card({ id: "c1", word: "chợ", phonetic: null, example: null }),
        card({ id: "c2", word: "nông dân", meaning: null, phonetic: "/noŋ zən/" }),
      ]),
    );

    const html = await renderPage();
    const rows = html.split("<li ").slice(1);

    expect(rows).toHaveLength(2);
    // c1: meaning only; c2: example only.
    expect(rows[0]!.match(/<p[ >]/g)).toHaveLength(1);
    expect(rows[0]!.includes("t͡ɕɤ")).toBe(false);
    expect(rows[1]!.match(/<p[ >]/g)).toHaveLength(1);
    expect(rows[1]!.includes("/noŋ zən/")).toBe(true);
    // The always-mounted status line (role="status") and the aria-hidden due-line
    // skeleton (D-18) are empty by design.
    const withoutDesignedEmpties = html
      .replace(/<p role="status"[^>]*><\/p>/, "")
      .replace(/<span aria-hidden="true"[^>]*animate-pulse[^>]*><\/span>/, "");

    expect(withoutDesignedEmpties).not.toMatch(/<(span|p)[^>]*><\/(span|p)>/);
  });

  it("puts the target language on headword, phonetic and example and the native language on the meaning", async () => {
    api(detailOk([card()]));

    const html = await renderPage();

    expect(html).toMatch(/<span lang="vi"[^>]*>chợ<\/span>/);
    expect(html).toMatch(/<span lang="vi"[^>]*>\/t͡ɕɤ̌ː\/<\/span>/);
    expect(html).toMatch(/<p lang="vi"[^>]*>Mẹ đi chợ mỗi sáng\.<\/p>/);
    expect(html).toMatch(/<p lang="en"[^>]*>market<\/p>/);
  });

  it("uses the taller line height for zh examples", async () => {
    profile = { ...profile, targetLanguage: "zh" };
    api(detailOk([card({ word: "市场", example: "我每天去市场。" })]));

    const html = await renderPage();

    expect(html).toMatch(/<p lang="zh"[^>]*leading-7[^>]*>我每天去市场。<\/p>/);
  });

  it("keeps long meanings and examples in full, wrapping instead of truncating", async () => {
    const meaning = "m".repeat(300);
    const example = "e".repeat(400);
    api(detailOk([card({ meaning, example })]));

    const html = await renderPage();

    expect(html).toContain(meaning);
    expect(html).toContain(example);
    expect(html).toContain("break-words");
    expect(html).not.toContain("truncate");
  });

  it("renders no image element or placeholder frame, and lets the browser skip off-screen rows", async () => {
    api(detailOk([card(), card({ id: "c2", word: "nông dân" })]));

    const html = await renderPage();

    expect(html).not.toContain("<img");
    expect(html).not.toContain("<svg role=\"img\"");
    expect(html).not.toMatch(/thumbnail|placeholder/i);
    expect(html).toContain("content-visibility:auto");
  });

  it("renders card and collection text as escaped text", async () => {
    api(
      detailOk([card({ meaning: "<script>alert(1)</script>" })], {
        id: COLLECTION_ID,
        name: "<b>x</b>",
        isDefault: false,
      }),
    );

    const html = await renderPage();

    expect(html).not.toContain("<script>");
    expect(html).not.toContain("<b>x</b>");
    expect(html).toContain("&lt;script&gt;alert(1)&lt;/script&gt;");
    expect(html).toContain("&lt;b&gt;x&lt;/b&gt;");
  });
});

describe("word levels off (G-05-12)", () => {
  const storedLevels = () => [
    card({ id: "c1", word: "chợ", cefr: "B1" }),
    card({ id: "c2", word: "nông dân", cefr: "hsk3" }),
  ];

  it("shows no level badge for cards that store a level when the server switch is false", async () => {
    profile = { ...profile, wordLevels: false };
    api(detailOk(storedLevels()));

    const html = await renderPage();

    expect(html).toContain("chợ");
    expect(html).toContain("nông dân");
    expect(html).not.toContain('role="img"');
    expect(html).not.toContain("Level B1");
    expect(html).not.toContain("Level HSK 3");
  });

  it("treats a profile without the field as off", async () => {
    const { wordLevels: _omitted, ...withoutField } = profile;
    profile = withoutField;
    api(detailOk(storedLevels()));

    const html = await renderPage();

    expect(html).toContain("chợ");
    expect(html).not.toContain('role="img"');
    expect(html).not.toContain("Level B1");
    expect(html).not.toContain("Level HSK 3");
  });

  it("still shows the stored level when the server switch is true", async () => {
    profile = { ...profile, wordLevels: true };
    api(detailOk(storedLevels()));

    const html = await renderPage();

    expect(html).toContain('aria-label="Level B1"');
    expect(html).toContain('aria-label="Level HSK 3"');
  });
});

describe("collection detail Rename control (D-02)", () => {
  it("shows Rename in the header for a named collection", async () => {
    api(detailOk([card()]));

    const html = await renderPage();

    expect(html).toContain('aria-label="Rename Travel"');
    expect(html.indexOf("<h1")).toBeLessThan(html.indexOf('aria-label="Rename Travel"'));
  });

  it("shows Rename for the default collection under its localized name", async () => {
    api(detailOk([card()], { id: DEFAULT_ID, name: null, isDefault: true }));

    expect(await renderPage("en", DEFAULT_ID)).toContain('aria-label="Rename My words"');
  });
});

describe("collection detail Delete control (D-02, D-03)", () => {
  it("shows Delete in the header for a non-default collection", async () => {
    api(detailOk([card()]));

    const html = await renderPage();

    expect(html).toContain('aria-label="Delete Travel"');
    expect(html.indexOf("<h1")).toBeLessThan(html.indexOf('aria-label="Delete Travel"'));
  });

  it("shows no Delete for the default collection, Rename only", async () => {
    api(detailOk([card()], { id: DEFAULT_ID, name: null, isDefault: true }));

    const html = await renderPage("en", DEFAULT_ID);
    // Card rows have their own Delete; the header is everything before the list.
    const header = html.split("<ul")[0]!;

    expect(html).not.toContain("Delete My words");
    expect(header).not.toMatch(/>Delete</);
    expect(html).toContain('aria-label="Rename My words"');
  });
});

describe("collection detail Study entry (STUDY-01, D-18)", () => {
  it("puts the Study link after Add word and before Rename, with its href and accessible name", async () => {
    api(detailOk([card()]));

    const html = await renderPage();

    expect(html).toMatch(
      new RegExp(
        `<a [^>]*href="/en/collections/${COLLECTION_ID}/study"[^>]*aria-label="Study Travel"[^>]*>|` +
          `<a [^>]*aria-label="Study Travel"[^>]*href="/en/collections/${COLLECTION_ID}/study"[^>]*>`,
      ),
    );
    expect(html.match(/>Study</g)).toHaveLength(1);
    expect(html.indexOf(">Add word<")).toBeLessThan(html.indexOf('aria-label="Study Travel"'));
    expect(html.indexOf('aria-label="Study Travel"')).toBeLessThan(
      html.indexOf('aria-label="Rename Travel"'),
    );
    expect(html).not.toMatch(/<a [^>]*>(?:(?!<\/a>)[\s\S])*<button/);
  });

  it("puts the Study settings button between Study and Rename (D-15)", async () => {
    api(detailOk([card()]));

    const html = await renderPage();

    expect(html.match(/>Study settings</g)).toHaveLength(1);
    expect(html.indexOf('aria-label="Study Travel"')).toBeLessThan(html.indexOf(">Study settings<"));
    expect(html.indexOf(">Study settings<")).toBeLessThan(html.indexOf('aria-label="Rename Travel"'));
    // A closed dialog renders no settings request on the server.
    expect(fetchMock.mock.calls.some(([url]) => String(url).includes("/study/settings"))).toBe(false);
  });

  it("renders the Study link for an empty collection too", async () => {
    api(detailOk([]));

    const html = await renderPage();

    expect(html).toContain('aria-label="Study Travel"');
    expect(html).toContain(`href="/en/collections/${COLLECTION_ID}/study"`);
  });

  it("uses the localized default name in the Study accessible name", async () => {
    api(detailOk([card()], { id: DEFAULT_ID, name: null, isDefault: true }));

    expect(await renderPage("en", DEFAULT_ID)).toContain('aria-label="Study My words"');
  });

  it("reserves the due line under the card count and makes no due-counts request on the server", async () => {
    api(detailOk([card()]));

    const html = await renderPage();

    expect(html.indexOf(">1 card<")).toBeLessThan(html.indexOf('class="min-h-5"><span'));
    expect(html.indexOf('class="min-h-5"><span')).toBeLessThan(html.indexOf(">Add word<"));
    expect(fetchMock.mock.calls.some(([url]) => String(url).includes("due-counts"))).toBe(false);
  });

  it("shows no Study link when the cards fail to load", async () => {
    api(new Response("{}", { status: 500 }));

    expect(await renderPage()).not.toContain("Study");
  });
});

describe("collection detail Add word control (COLL-04, D-09)", () => {
  it("shows exactly one filled Add word button, first in the header action row", async () => {
    api(detailOk([card()]));

    const html = await renderPage();

    expect(html.match(/>Add word</g)).toHaveLength(1);
    expect(html.indexOf("<h1")).toBeLessThan(html.indexOf(">Add word<"));
    expect(html.indexOf(">Add word<")).toBeLessThan(html.indexOf('aria-label="Rename Travel"'));
  });

  it("keeps the one Add word button in the header when the collection is empty", async () => {
    api(detailOk([]));

    const html = await renderPage();

    expect(html.match(/>Add word</g)).toHaveLength(1);
    expect(html.indexOf(">Add word<")).toBeLessThan(html.indexOf("<h2"));
  });

  it("mounts the always-present status line under the header", async () => {
    api(detailOk([card()]));

    const html = await renderPage();

    expect(html).toMatch(/<p role="status"[^>]*><\/p>/);
    expect(html.indexOf('role="status"')).toBeGreaterThan(html.indexOf("<h1"));
  });

  it("shows no Add word control when the cards fail to load", async () => {
    api(new Response("{}", { status: 500 }));

    expect(await renderPage()).not.toContain("Add word");
  });
});

describe("card row actions (COLL-05, D-08)", () => {
  it("gives every card row an Edit and a Delete button named after its word, inside the row's actions", async () => {
    api(detailOk([card({ id: "c2", word: "nông dân" }), card()]));

    const rows = (await renderPage()).split("<li ").slice(1);

    expect(rows).toHaveLength(2);
    expect(rows[0]).toContain('aria-label="Edit nông dân"');
    expect(rows[0]).toContain('aria-label="Delete nông dân"');
    expect(rows[1]).toContain('aria-label="Edit chợ"');
    expect(rows[1]).toContain('aria-label="Delete chợ"');
    expect(rows[1]).toMatch(/<div class="flex justify-end gap-2">[^]*>Edit<\/button>[^]*>Delete<\/button>/);
  });

  it("shows card Delete on the default collection too (only collection Delete is withheld, D-02)", async () => {
    api(detailOk([card()], { id: DEFAULT_ID, name: null, isDefault: true }));

    const html = await renderPage("en", DEFAULT_ID);

    expect(html).toContain('aria-label="Delete chợ"');
    expect(html).not.toContain('aria-label="Delete My words"');
  });
});

describe("collection detail states (UI E5)", () => {
  it("shows the zero-card state with the analyze link and the zero count", async () => {
    api(detailOk([]));

    const html = await renderPage("vi");

    expect(html).toContain(">No cards yet<");
    expect(html).toContain("Add a word by hand, or scan a passage and save the words you want to practice.");
    expect(html).toMatch(/<a [^>]*href="\/vi\/analyze"[^>]*>Analyze a passage<\/a>/);
    expect(html).not.toContain("<li ");
  });

  it("links back to the collections grid", async () => {
    api(detailOk([card()]));

    const html = await renderPage();

    expect(html).toMatch(/<a [^>]*href="\/en\/collections"[^>]*>[^<]*(<svg[^>]*>.*?<\/svg>)?All collections<\/a>/);
  });

  it("calls notFound() when the API answers 404", async () => {
    api(new Response(JSON.stringify({ ok: false, error: "COLLECTION_NOT_FOUND" }), { status: 404 }));

    await expect(renderPage()).rejects.toBeInstanceOf(NotFoundSignal);
  });

  const alertText =
    /<[a-z]+ [^>]*role="alert"[^>]*>We couldn&#x27;t load your collections\. Reload the page to try again\.</;

  it("shows an alert with the back link, no list and no h1 on a 500", async () => {
    api(new Response("{}", { status: 500 }));

    const html = await renderPage();

    expect(html).toMatch(alertText);
    expect(html).toContain('href="/en/collections"');
    expect(html).not.toContain("<ul");
    expect(html).not.toContain("<h1");
  });

  it("shows the same alert when the request throws", async () => {
    api(new Error("network down"));

    const html = await renderPage();

    expect(html).toMatch(alertText);
    expect(html).not.toContain("<ul");
  });

  it("never renders API error text", async () => {
    api(new Response(JSON.stringify({ ok: false, error: "SECRET_DETAIL" }), { status: 500 }));

    expect(await renderPage()).not.toContain("SECRET_DETAIL");
  });
});

describe("collection not-found segment", () => {
  it("renders the title, body and an outline link back to the collections grid", async () => {
    const { default: CollectionNotFound } = await import(
      "@/app/[locale]/(app)/collections/[collectionId]/not-found"
    );
    const html = renderToStaticMarkup(
      createElement("div", null, (await CollectionNotFound()) as ReactNode),
    );

    expect(html).toMatch(/<h1[^>]*>Collection not found<\/h1>/);
    expect(html).toContain("This collection doesn&#x27;t exist or was deleted.");
    expect(html).toMatch(/<a [^>]*href="\/en\/collections"[^>]*>All collections<\/a>/);
  });
});

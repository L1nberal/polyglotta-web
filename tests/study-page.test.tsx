import { beforeEach, describe, expect, it, vi } from "vitest";
import type { ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { NextIntlClientProvider, createTranslator } from "next-intl";
import { flatten, loadCatalog } from "./helpers";

/**
 * STUDY-01 / D-18 / T-04-35 — runs the real study page Server Component, the
 * real getServerSession and fetchCollections, mocking only framework edges
 * (next/headers, next-intl/server, notFound) and global fetch as the API.
 */

let cookieString = "";

vi.mock("next/headers", () => ({
  cookies: async () => ({ toString: () => cookieString }),
}));
vi.mock("next-intl/server", () => ({
  getTranslations: async (namespace: string) =>
    createTranslator({ locale: "en", messages: loadCatalog("en"), namespace }),
  setRequestLocale: () => {},
}));

class NotFoundMarker extends Error {}
const notFoundMock = vi.fn(() => {
  throw new NotFoundMarker("NEXT_NOT_FOUND");
});

vi.mock("next/navigation", () => ({
  notFound: () => notFoundMock(),
  useRouter: () => ({ refresh: vi.fn(), push: vi.fn() }),
}));
vi.mock("@/features/study/study-api", () => ({
  browserTimeZone: () => "UTC",
  fetchNextCard: vi.fn(() => new Promise(() => {})),
  postReview: vi.fn(() => new Promise(() => {})),
  fetchDueCounts: vi.fn(() => new Promise(() => {})),
  fetchStudySettings: vi.fn(() => new Promise(() => {})),
  saveStudySettings: vi.fn(() => new Promise(() => {})),
}));

const en = flatten(loadCatalog("en"));
const fetchMock = vi.fn();

const OWNED_ID = "11111111-1111-4111-8111-111111111111";
const FOREIGN_ID = "99999999-9999-4999-8999-999999999999";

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
    id: OWNED_ID,
    name: "Travel",
    isDefault: false,
    cardCount: 5,
    createdAt: "2026-11-01T10:00:00.000Z",
    updatedAt: "2026-11-15T10:00:00.000Z",
    ...over,
  };
}

function api(listResponse: Response | Error, meResponse?: Response) {
  fetchMock.mockImplementation(async (url: string) => {
    if (url.endsWith("/api/me")) {
      return meResponse ?? new Response(JSON.stringify(profile), { status: 200 });
    }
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

async function renderPage(collectionId: string): Promise<string> {
  const { default: StudyPage } = await import(
    "@/app/[locale]/(app)/collections/[collectionId]/study/page"
  );
  const element = await StudyPage({ params: Promise.resolve({ locale: "en", collectionId }) });

  return renderToStaticMarkup(
    <NextIntlClientProvider locale="en" messages={loadCatalog("en")} timeZone="UTC">
      {element as ReactNode}
    </NextIntlClientProvider>,
  );
}

/** renderToStaticMarkup escapes apostrophes and quotes in text nodes. */
function escapeHtml(text: string): string {
  return text.replace(/&/g, "&amp;").replace(/'/g, "&#x27;").replace(/"/g, "&quot;");
}

beforeEach(() => {
  fetchMock.mockReset();
  notFoundMock.mockClear();
  vi.stubGlobal("fetch", fetchMock);
  cookieString = "better-auth.session_token=abc";
});

describe("study page (STUDY-01, D-18)", () => {
  it("renders the heading, the back link and the session for an owned collection", async () => {
    api(listOk([collection()]));

    const html = await renderPage(OWNED_ID);

    expect(html).toContain(escapeHtml(en["study.heading"]!.replace("{name}", "Travel")));
    expect(html).toContain(`href="/en/collections/${OWNED_ID}"`);
    expect(html).toContain(escapeHtml(en["study.back"]!));
    expect(html).not.toContain('role="alert"');
    expect(notFoundMock).not.toHaveBeenCalled();
  });

  it.each([
    ["an id absent from the list", "22222222-2222-4222-8222-222222222222"],
    ["another learner's id", FOREIGN_ID],
    ["a malformed id", "not-a-uuid"],
  ])("calls notFound() for %s", async (_label, id) => {
    api(listOk([collection()]));

    await expect(renderPage(id)).rejects.toBeInstanceOf(NotFoundMarker);
    expect(notFoundMock).toHaveBeenCalledTimes(1);
  });
});

describe("study page load error", () => {
  it("renders the load error with a link back when the read answers 500", async () => {
    api(new Response("{}", { status: 500 }));

    const html = await renderPage(OWNED_ID);

    expect(html).toContain('role="alert"');
    expect(html).toContain(escapeHtml(en["collections.loadError"]!));
    expect(html).toContain('href="/en/collections"');
    expect(html).toContain(escapeHtml(en["collections.back"]!));
    expect(notFoundMock).not.toHaveBeenCalled();
  });

  it("renders the load error when the request itself rejects", async () => {
    api(new Error("network down"));

    const html = await renderPage(OWNED_ID);

    expect(html).toContain('role="alert"');
    expect(html).toContain('href="/en/collections"');
    expect(notFoundMock).not.toHaveBeenCalled();
  });
});

describe("study page without a session", () => {
  it("renders nothing", async () => {
    api(listOk([collection()]), new Response("{}", { status: 401 }));

    expect(await renderPage(OWNED_ID)).toBe("");
    expect(notFoundMock).not.toHaveBeenCalled();
  });
});

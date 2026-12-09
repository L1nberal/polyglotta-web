import { beforeEach, describe, expect, it, vi } from "vitest";
import type { ReactElement } from "react";

/**
 * SCAN-01 / T-02-16 / COLL-02 — runs the real analyze page, getServerSession and
 * fetchCollections, mocking only framework edges and the API (global fetch).
 * The workspace is stubbed so its props expose what the server decided.
 */

let cookieString = "";

vi.mock("next/headers", () => ({
  cookies: async () => ({ toString: () => cookieString }),
}));
vi.mock("next-intl/server", () => ({
  getTranslations: async () => (key: string) => `name:${key}`,
  setRequestLocale: () => {},
}));
vi.mock("@/features/analysis/AnalysisWorkspace", () => ({
  AnalysisWorkspace: function AnalysisWorkspaceStub() {
    return null;
  },
}));
vi.mock("@/features/tour/TourLoader", () => ({
  TourLoader: function TourLoaderStub() {
    return null;
  },
}));

const fetchMock = vi.fn();

const profile = (over: Record<string, unknown> = {}) => ({
  id: "u1",
  name: "n",
  email: "e@x.y",
  nativeLanguage: "en",
  targetLanguage: "vi",
  onboardingCompleted: true,
  ...over,
});

const COLLECTIONS = [
  {
    id: "11111111-1111-4111-8111-111111111111",
    name: null,
    isDefault: true,
    cardCount: 0,
    createdAt: "2026-11-01T00:00:00.000Z",
    updatedAt: "2026-11-01T00:00:00.000Z",
  },
  {
    id: "22222222-2222-4222-8222-222222222222",
    name: "Travel",
    isDefault: false,
    cardCount: 3,
    createdAt: "2026-11-02T00:00:00.000Z",
    updatedAt: "2026-11-02T00:00:00.000Z",
  },
];

/** A fresh Response per call: a Response body can only be read once. */
function route(handlers: {
  session: () => Response | Promise<Response>;
  collections: () => Response | Promise<Response>;
}) {
  fetchMock.mockImplementation(async (input: string | URL | Request) => {
    const url = String(input);

    return url.includes("/api/collections") ? handlers.collections() : handlers.session();
  });
}

function collectionsCalls(): number {
  return fetchMock.mock.calls.filter(([url]) => String(url).includes("/api/collections")).length;
}

async function renderPage() {
  const { default: AnalyzePage } = await import("@/app/[locale]/(app)/analyze/page");
  return AnalyzePage({ params: Promise.resolve({ locale: "en" }) });
}

type PageElement = ReactElement<{
  collections: unknown;
  children: [
    ReactElement<{ targetLanguage: string; targetName: string }>,
    ReactElement<{ autoStart: boolean }>,
  ];
}>;

beforeEach(() => {
  fetchMock.mockReset();
  vi.stubGlobal("fetch", fetchMock);
  cookieString = "better-auth.session_token=abc";
});

describe("analyze page", () => {
  it("wraps the workspace in CollectionChoiceProvider with the fetched collections", async () => {
    route({
      session: () => new Response(JSON.stringify(profile()), { status: 200 }),
      collections: () =>
        new Response(JSON.stringify({ ok: true, collections: COLLECTIONS }), { status: 200 }),
    });

    const element = (await renderPage()) as PageElement;
    const { CollectionChoiceProvider } = await import(
      "@/features/analysis/CollectionChoiceContext"
    );
    const { AnalysisWorkspace } = await import("@/features/analysis/AnalysisWorkspace");

    expect(element.type).toBe(CollectionChoiceProvider);
    expect(element.props.collections).toEqual(COLLECTIONS);
    expect(element.props.children[0].type).toBe(AnalysisWorkspace);
  });

  it("passes the profile target language and its localized name to the workspace", async () => {
    route({
      session: () => new Response(JSON.stringify(profile()), { status: 200 }),
      collections: () =>
        new Response(JSON.stringify({ ok: true, collections: COLLECTIONS }), { status: 200 }),
    });

    const element = (await renderPage()) as PageElement;
    const workspace = element.props.children[0];

    expect(workspace.props.targetLanguage).toBe("vi");
    expect(workspace.props.targetName).toBe("name:vi");
  });

  it("passes null collections when the list call fails, so the workspace shows the load error", async () => {
    route({
      session: () => new Response(JSON.stringify(profile()), { status: 200 }),
      collections: () => new Response("{}", { status: 500 }),
    });

    const element = (await renderPage()) as PageElement;
    const { CollectionChoiceProvider } = await import(
      "@/features/analysis/CollectionChoiceContext"
    );

    expect(element.type).toBe(CollectionChoiceProvider);
    expect(element.props.collections).toBeNull();
    expect(element.props.children[0].props.targetLanguage).toBe("vi");
  });

  it("passes null collections when the list call throws", async () => {
    route({
      session: () => new Response(JSON.stringify(profile()), { status: 200 }),
      collections: () => {
        throw new Error("network down");
      },
    });

    const element = (await renderPage()) as PageElement;

    expect(element.props.collections).toBeNull();
  });

  it("starts the first-entry tour only when the server reports tourCompletedAt as null (D-18)", async () => {
    const collections = () =>
      new Response(JSON.stringify({ ok: true, collections: COLLECTIONS }), { status: 200 });
    const { TourLoader } = await import("@/features/tour/TourLoader");

    for (const [tourCompletedAt, expected] of [
      [null, true],
      ["2026-11-30T10:00:00.000Z", false],
      [undefined, false],
    ] as const) {
      route({
        session: () =>
          new Response(
            JSON.stringify(tourCompletedAt === undefined ? profile() : profile({ tourCompletedAt })),
            { status: 200 },
          ),
        collections,
      });

      const element = (await renderPage()) as PageElement;
      const tour = element.props.children[1];

      expect(tour.type).toBe(TourLoader);
      expect(tour.props.autoStart, String(tourCompletedAt)).toBe(expected);
    }
  });

  it("renders nothing when the session is not usable (the layout already redirected)", async () => {
    route({
      session: () => new Response("{}", { status: 401 }),
      collections: () =>
        new Response(JSON.stringify({ ok: true, collections: COLLECTIONS }), { status: 200 }),
    });

    expect(await renderPage()).toBeNull();
    expect(collectionsCalls()).toBe(0);
  });
});

import { beforeEach, describe, expect, it, vi } from "vitest";

/**
 * D-04 — the Phase 2 My words page is retired: /[locale]/saved is a server
 * redirect to /[locale]/collections with no copy and no API call.
 */

class RedirectSignal extends Error {
  constructor(public readonly target: string) {
    super(`redirect:${target}`);
  }
}

vi.mock("next/navigation", () => ({
  redirect: (target: string) => {
    throw new RedirectSignal(target);
  },
}));

const fetchMock = vi.fn();

async function callPage(locale: string): Promise<RedirectSignal> {
  const { default: SavedPage } = await import("@/app/[locale]/(app)/saved/page");

  try {
    await SavedPage({ params: Promise.resolve({ locale }) });
  } catch (error) {
    if (error instanceof RedirectSignal) return error;
    throw error;
  }

  throw new Error("expected the page to redirect");
}

beforeEach(() => {
  fetchMock.mockReset();
  vi.stubGlobal("fetch", fetchMock);
});

describe("saved page redirect (D-04)", () => {
  it("redirects to the collections grid under the same locale", async () => {
    expect((await callPage("en")).target).toBe("/en/collections");
    expect((await callPage("vi")).target).toBe("/vi/collections");
    expect((await callPage("zh")).target).toBe("/zh/collections");
  });

  it("does not call the API", async () => {
    await callPage("en");

    expect(fetchMock).not.toHaveBeenCalled();
  });
});

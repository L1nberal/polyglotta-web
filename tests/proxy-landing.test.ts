import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest, NextResponse } from "next/server";

/**
 * The landing page sends a signed-in learner into the app instead of showing
 * the marketing page again. The check lives in the proxy so the landing page
 * itself stays static for visitors and crawlers, who carry no session cookie.
 */

const intl = vi.fn(() => NextResponse.next());
vi.mock("next-intl/middleware", () => ({ default: () => intl }));

const fetchMock = vi.fn();

beforeEach(() => {
  vi.stubGlobal("fetch", fetchMock);
});

afterEach(() => {
  vi.unstubAllGlobals();
  fetchMock.mockReset();
  intl.mockClear();
});

const profile = (over: Record<string, unknown> = {}) => ({
  id: "u1",
  name: "n",
  email: "e@x.y",
  nativeLanguage: "vi",
  targetLanguage: "zh",
  onboardingCompleted: true,
  ...over,
});

function apiReturns(status: number, body: unknown = {}) {
  fetchMock.mockResolvedValue(new Response(JSON.stringify(body), { status }));
}

async function run(path: string, cookie?: string) {
  const { default: proxy } = await import("@/proxy");
  const request = new NextRequest(`https://polyglotta.test${path}`, {
    headers: cookie ? { cookie } : {},
  });
  return proxy(request);
}

const SESSION = "better-auth.session_token=abc";
const SECURE_SESSION = "__Secure-better-auth.session_token=abc";

describe("proxy: signed-in learners skip the landing page", () => {
  it.each(["/vi", "/vi/", "/en", "/zh", "/"])("sends a signed-in learner from %s to their home", async (path) => {
    apiReturns(200, profile());
    const response = await run(path, SESSION);

    expect(response.status).toBe(307);
    expect(new URL(response.headers.get("location")!).pathname).toBe("/vi/home");
    expect(intl).not.toHaveBeenCalled();
  });

  it("recognises the __Secure- session cookie used over https", async () => {
    apiReturns(200, profile({ nativeLanguage: "en" }));
    const response = await run("/vi", SECURE_SESSION);

    expect(new URL(response.headers.get("location")!).pathname).toBe("/en/home");
  });

  it("forwards the incoming cookie to /api/me", async () => {
    apiReturns(200, profile());
    await run("/vi", `locale=vi; ${SESSION}`);

    const [url, init] = fetchMock.mock.calls[0]!;
    expect(String(url)).toMatch(/\/api\/me$/);
    expect((init as RequestInit).headers).toMatchObject({ cookie: `locale=vi; ${SESSION}` });
  });

  it("sends a verified learner who has not finished onboarding to the wizard", async () => {
    apiReturns(200, profile({ onboardingCompleted: false, nativeLanguage: null }));
    const response = await run("/vi", SESSION);

    expect(new URL(response.headers.get("location")!).pathname).toBe("/vi/onboarding");
  });

  it("shows the landing page without calling the API when there is no session cookie", async () => {
    await run("/vi", "locale=vi");

    expect(fetchMock).not.toHaveBeenCalled();
    expect(intl).toHaveBeenCalledOnce();
  });

  it.each([
    ["unverified (403)", 403],
    ["expired session (401)", 401],
    ["API error (500)", 500],
  ])("shows the landing page for an %s answer", async (_label, status) => {
    apiReturns(status);
    const response = await run("/vi", SESSION);

    expect(response.headers.get("location")).toBeNull();
    expect(intl).toHaveBeenCalledOnce();
  });

  it("shows the landing page when the API is unreachable", async () => {
    fetchMock.mockRejectedValue(new TypeError("fetch failed"));
    const response = await run("/vi", SESSION);

    expect(response.headers.get("location")).toBeNull();
    expect(intl).toHaveBeenCalledOnce();
  });

  it.each(["/vi/privacy", "/vi/terms", "/vi/sign-in", "/vi/analyze"])(
    "leaves %s to the locale middleware and never calls the API",
    async (path) => {
      await run(path, SESSION);

      expect(fetchMock).not.toHaveBeenCalled();
      expect(intl).toHaveBeenCalledOnce();
    },
  );
});

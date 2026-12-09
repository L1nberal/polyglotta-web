import { beforeEach, describe, expect, it, vi } from "vitest";

/**
 * AUTH-03 / ONBD-01 — runs the real (app) layout Server Component and the real
 * getServerSession, mocking only framework edges (next/headers, next/navigation,
 * next-intl, LogoutButton) and global fetch standing in for the API.
 */

class Redirect extends Error {
  constructor(public url: string) {
    super(`REDIRECT:${url}`);
  }
}

let cookieString = "";

vi.mock("next/headers", () => ({
  cookies: async () => ({ toString: () => cookieString }),
}));
vi.mock("next/navigation", () => ({
  redirect: (url: string) => {
    throw new Redirect(url);
  },
}));
vi.mock("next-intl/server", () => ({
  getTranslations: async () => (key: string) => key,
  setRequestLocale: () => {},
}));
vi.mock("@/features/auth/LogoutButton", () => ({ LogoutButton: () => null }));

const fetchMock = vi.fn();

function apiReturns(status: number, body: unknown = {}) {
  fetchMock.mockResolvedValue(
    new Response(JSON.stringify(body), { status }),
  );
}

async function runGate(locale: string) {
  const { default: AppLayout } = await import("@/app/[locale]/(app)/layout");
  try {
    await AppLayout({ children: null, params: Promise.resolve({ locale }) });
    return "pass";
  } catch (e) {
    if (e instanceof Redirect) return e.url;
    throw e;
  }
}

const profile = (over: Record<string, unknown> = {}) => ({
  id: "u1",
  name: "n",
  email: "e@x.y",
  nativeLanguage: "en",
  targetLanguage: "vi",
  onboardingCompleted: true,
  ...over,
});

beforeEach(() => {
  fetchMock.mockReset();
  vi.stubGlobal("fetch", fetchMock);
  cookieString = "better-auth.session_token=abc";
});

describe("(app) layout server gate", () => {
  it("redirects to signup when there is no cookie, without calling the API", async () => {
    cookieString = "";
    expect(await runGate("en")).toBe("/en/signup");
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("redirects to signup when the API rejects the session (401)", async () => {
    apiReturns(401);
    expect(await runGate("vi")).toBe("/vi/signup");
  });

  it("redirects to signup when the user is unverified (403)", async () => {
    apiReturns(403);
    expect(await runGate("en")).toBe("/en/signup");
  });

  it("fails closed to signup when the API is unreachable", async () => {
    fetchMock.mockRejectedValue(new Error("down"));
    expect(await runGate("en")).toBe("/en/signup");
  });

  it("forwards the incoming cookie to /api/me", async () => {
    apiReturns(200, profile());
    await runGate("en");
    const [url, init] = fetchMock.mock.calls[0]!;
    expect(String(url)).toMatch(/\/api\/me$/);
    expect(init.headers.cookie).toBe(cookieString);
  });

  it("redirects a verified, not-onboarded user to onboarding", async () => {
    apiReturns(200, profile({ onboardingCompleted: false, nativeLanguage: null }));
    expect(await runGate("en")).toBe("/en/onboarding");
  });

  it("redirects to onboarding when completed but native language missing", async () => {
    apiReturns(200, profile({ nativeLanguage: null }));
    expect(await runGate("zh")).toBe("/zh/onboarding");
  });

  it("lets an onboarded user through in their native-language subtree", async () => {
    apiReturns(200, profile({ nativeLanguage: "en" }));
    expect(await runGate("en")).toBe("pass");
  });

  it("pulls an onboarded user into their native-language subtree", async () => {
    apiReturns(200, profile({ nativeLanguage: "vi" }));
    expect(await runGate("en")).toBe("/vi/analyze");
  });
});

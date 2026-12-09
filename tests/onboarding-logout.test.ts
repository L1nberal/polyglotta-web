import { beforeEach, describe, expect, it, vi } from "vitest";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";

/**
 * AUTH-05 — every authenticated page (onboarding and the (app) shell) carries
 * the logout control through the shared AppHeader. Runs the real page, layout
 * and header; mocks only framework edges, LogoutButton and the wizard.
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
  usePathname: () => "/en/analyze",
}));
vi.mock("next/link", () => ({
  default: ({ href, children }: { href: string; children: unknown }) =>
    createElement("a", { href }, children as never),
}));
vi.mock("next-intl/server", () => ({
  getTranslations: async () => (key: string) => key,
  setRequestLocale: () => {},
}));
vi.mock("@/features/auth/LogoutButton", () => ({
  LogoutButton: ({ label }: { label: string }) =>
    createElement("button", { "data-testid": "logout" }, label),
}));
vi.mock("@/features/onboarding/LanguageWizard", () => ({
  LanguageWizard: () => createElement("div", { "data-testid": "wizard" }),
}));

const fetchMock = vi.fn();

function apiReturns(status: number, body: unknown = {}) {
  fetchMock.mockResolvedValue(new Response(JSON.stringify(body), { status }));
}

const profile = (over: Record<string, unknown> = {}) => ({
  id: "u1",
  name: "n",
  email: "e@x.y",
  nativeLanguage: null,
  targetLanguage: null,
  onboardingCompleted: false,
  ...over,
});

async function runOnboarding(locale: string) {
  const { default: OnboardingPage } = await import("@/app/[locale]/(auth)/onboarding/page");
  try {
    return await OnboardingPage({ params: Promise.resolve({ locale }) });
  } catch (e) {
    if (e instanceof Redirect) return e.url;
    throw e;
  }
}

beforeEach(() => {
  fetchMock.mockReset();
  vi.stubGlobal("fetch", fetchMock);
  cookieString = "better-auth.session_token=abc";
});

describe("onboarding page carries the shared header (AUTH-05)", () => {
  it("renders the brand and logout control before the wizard for a not-onboarded user", async () => {
    apiReturns(200, profile());

    const element = await runOnboarding("en");
    expect(typeof element).not.toBe("string");

    const html = renderToStaticMarkup(element as Parameters<typeof renderToStaticMarkup>[0]);
    const logoutAt = html.indexOf('data-testid="logout"');
    const wizardAt = html.indexOf('data-testid="wizard"');

    expect(logoutAt).toBeGreaterThan(-1);
    expect(wizardAt).toBeGreaterThan(logoutAt);
    expect(html).toContain("brand");
  });

  it("still redirects to signup when there is no cookie", async () => {
    cookieString = "";
    expect(await runOnboarding("en")).toBe("/en/signup");
  });

  it("still redirects an onboarded user to their native-language home", async () => {
    apiReturns(200, profile({ nativeLanguage: "vi", targetLanguage: "en", onboardingCompleted: true }));
    expect(await runOnboarding("en")).toBe("/vi/home");
  });
});

describe("(app) layout carries the same header (AUTH-05)", () => {
  it("renders the logout control for an onboarded user", async () => {
    apiReturns(200, profile({ nativeLanguage: "en", targetLanguage: "vi", onboardingCompleted: true }));

    const { default: AppLayout } = await import("@/app/[locale]/(app)/layout");
    const element = await AppLayout({ children: null, params: Promise.resolve({ locale: "en" }) });
    const html = renderToStaticMarkup(element);

    expect(html).toContain('data-testid="logout"');
    expect(html).toContain("brand");
  });

  it("renders the Analyze and Collections nav links under the header", async () => {
    apiReturns(200, profile({ nativeLanguage: "en", targetLanguage: "vi", onboardingCompleted: true }));

    const { default: AppLayout } = await import("@/app/[locale]/(app)/layout");
    const element = await AppLayout({ children: null, params: Promise.resolve({ locale: "en" }) });
    const html = renderToStaticMarkup(element);

    expect(html).toContain('href="/en/analyze"');
    expect(html).toContain('href="/en/collections"');
    expect(html.indexOf('data-testid="logout"')).toBeLessThan(html.indexOf('href="/en/analyze"'));
  });
});
